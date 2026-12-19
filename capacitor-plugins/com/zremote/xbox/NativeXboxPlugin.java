package com.zremote.xbox;

import android.content.Context;
import android.net.wifi.WifiManager;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.SocketTimeoutException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPublicKeySpec;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.Arrays;
import java.util.Collections;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.Cipher;
import javax.crypto.spec.IvParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** Native SmartGlass implementation for standalone phone-to-console UDP connections. */
@CapacitorPlugin(name = "NativeXbox")
public class NativeXboxPlugin extends Plugin {
    private static final String TAG = "ZRemote-NativeXbox";
    private static final int PORT = 5050;
    private static final int MAX_SUBNET_PROBES = 256;
    private static final byte[] PRE_SALT = hex("d637f1aae2f0418c");
    private static final byte[] POST_SALT = hex("a8f81a574e228ab7");
    private static final byte[] CORE_CHANNEL = new byte[8];
    private static final String[][] CHANNELS = {
        {"input", "10", "fa20b8ca66fb46e0adb60b978a59d35f"},
        {"media", "11", "48a9ca24eb6d4e128c43d57469edd3cd"},
        {"text", "12", "7af3e6a2488b40cba93179c04b7da3a0"}
    };

    private final Object lock = new Object();
    private final Map<Integer, byte[]> channels = new HashMap<>();
    private final AtomicBoolean receiving = new AtomicBoolean(false);
    private volatile Thread heartbeatThread;
    private volatile long lastPacketAt;
    private volatile String handshakeFailure;
    private volatile String lastError;
    private DatagramSocket socket;
    private InetAddress xboxAddress;
    private String xboxName = "Xbox";
    private byte[] aesKey, baseIv, hmacKey;
    private int participantId;
    private long requestNumber = 1;
    private long sequenceNumber = 0;
    private long heldButtons;
    private long transientButtons;
    private final Map<Integer, Long> buttonReleaseTokens = new HashMap<>();
    private final Map<Integer, Long> heldButtonReleaseTokens = new HashMap<>();
    private float leftX, leftY, rightX, rightY, leftTrigger, rightTrigger;
    private long mediaRequestId = 1;
    private int textSessionId, textVersion;
    private boolean textSessionActive;
    private volatile boolean connected;
    private WifiManager.MulticastLock multicastLock;

    @PluginMethod
    public void discover(PluginCall call) {
        final String requestedIp = call.getString("ip", "");
        new Thread(() -> {
            WifiManager.MulticastLock wifiLock = acquireMulticastLock();
            try {
                JSONArray found = discoverConsoles(requestedIp);
                JSObject result = new JSObject();
                result.put("consoles", found);
                call.resolve(result);
            } catch (Exception e) {
                Log.e(TAG, "Discovery failed", e);
                call.reject("Discovery failed: " + e.getMessage(), e);
            } finally {
                releaseMulticastLock(wifiLock);
            }
        }, "native-xbox-discovery").start();
    }

    @PluginMethod
    public void connect(PluginCall call) {
        final String ip = call.getString("ip", "");
        if (ip == null || ip.trim().isEmpty()) { call.reject("Xbox IP required"); return; }
        new Thread(() -> {
            WifiManager.MulticastLock wifiLock = acquireMulticastLock();
            try {
                disconnectInternal(false);
                JSONArray candidates = discoverConsoles(ip.trim());
                if (candidates.length() == 0) throw new Exception("No SmartGlass response from " + ip + ". Check same Wi-Fi and Xbox remote features.");
                JSONObject console = candidates.getJSONObject(0);
                byte[] certificate = hex(console.optString("certificateHex", ""));
                if (certificate.length == 0) throw new Exception("Xbox discovery response did not include its device certificate");
                xboxAddress = InetAddress.getByName(ip.trim());
                xboxName = console.optString("name", "Xbox");
                socket = new DatagramSocket();
                socket.setSoTimeout(1000);
                socket.setBroadcast(true);
                prepareCrypto(certificate);
                CountDownLatch connectedLatch = new CountDownLatch(1);
                handshakeFailure = null;
                lastPacketAt = System.currentTimeMillis();
                receiving.set(true);
                Thread receiver = new Thread(() -> receiveLoop(connectedLatch), "native-xbox-udp");
                receiver.setDaemon(true);
                receiver.start();
                sendConnectRequest();
                if (!connectedLatch.await(10, TimeUnit.SECONDS)) {
                    throw new Exception("Xbox did not complete the SmartGlass handshake. Confirm remote features are enabled and allow connections from any device.");
                }
                if (!connected) throw new Exception(handshakeFailure == null ? "Xbox rejected the SmartGlass handshake" : handshakeFailure);
                sendLocalJoin();
                Thread.sleep(400);
                requestChannels();
                startHeartbeat();
                JSObject result = statusObject();
                call.resolve(result);
                notifyListeners("connected", result);
            } catch (Exception e) {
                Log.e(TAG, "SmartGlass connect failed", e);
                disconnectInternal(false);
                call.reject("Connect failed: " + e.getMessage(), e);
            } finally {
                releaseMulticastLock(wifiLock);
            }
        }, "native-xbox-connect").start();
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        disconnectInternal(true);
        JSObject result = new JSObject(); result.put("ok", true); call.resolve(result);
    }

    @PluginMethod
    public void sendButton(PluginCall call) {
        String button = call.getString("button", "a");
        int mask = buttonMask(button);
        if (mask == 0) { call.reject("Unsupported button: " + button); return; }
        try {
            requireInputChannel();
            final long releaseToken;
            synchronized (lock) {
                transientButtons |= mask;
                releaseToken = System.nanoTime();
                buttonReleaseTokens.put(mask, releaseToken);
                sendGamepad();
            }
            Thread t = new Thread(() -> {
                try {
                    Thread.sleep(100);
                    synchronized (lock) {
                        if (releaseToken == buttonReleaseTokens.getOrDefault(mask, 0L)) {
                            transientButtons &= ~mask;
                            buttonReleaseTokens.remove(mask);
                            if (connected) sendGamepad();
                        }
                    }
                } catch (Exception e) { Log.w(TAG, "Button release failed", e); }
            }, "native-xbox-button-release");
            t.setDaemon(true); t.start();
            JSObject result = new JSObject(); result.put("ok", true); result.put("button", button); call.resolve(result);
        } catch (Exception e) { call.reject(e.getMessage(), e); }
    }

    @PluginMethod
    public void sendButtonHold(PluginCall call) {
        String button = call.getString("button", "a");
        boolean hold = call.getBoolean("hold", true);
        int mask = buttonMask(button);
        if (mask == 0) { call.reject("Unsupported button: " + button); return; }
        try {
            requireInputChannel();
            synchronized (lock) {
                if (hold) {
                    heldButtons |= mask;
                    long token = System.nanoTime();
                    heldButtonReleaseTokens.put(mask, token);
                    scheduleHeldButtonFailsafe(mask, token);
                } else {
                    heldButtons &= ~mask;
                    heldButtonReleaseTokens.remove(mask);
                }
                sendGamepad();
            }
            JSObject result = new JSObject(); result.put("ok", true); call.resolve(result);
        } catch (Exception e) { call.reject(e.getMessage(), e); }
    }

    @PluginMethod
    public void sendSticks(PluginCall call) {
        try {
            requireInputChannel();
            synchronized (lock) {
                leftX = clamp((float) call.getData().optDouble("leftX", leftX), -1, 1);
                leftY = clamp((float) call.getData().optDouble("leftY", leftY), -1, 1);
                rightX = clamp((float) call.getData().optDouble("rightX", rightX), -1, 1);
                rightY = clamp((float) call.getData().optDouble("rightY", rightY), -1, 1);
                leftTrigger = clamp((float) call.getData().optDouble("leftTrigger", leftTrigger), 0, 1);
                rightTrigger = clamp((float) call.getData().optDouble("rightTrigger", rightTrigger), 0, 1);
                sendGamepad();
            }
            JSObject result = new JSObject(); result.put("ok", true); call.resolve(result);
        } catch (Exception e) { call.reject(e.getMessage(), e); }
    }

    @PluginMethod
    public void sendMedia(PluginCall call) {
        String command = call.getString("cmd", "playpause");
        int code = mediaCommand(command);
        if (code == 0) { call.reject("Unsupported media command: " + command); return; }
        try {
            byte[] channel = requireChannel(11);
            ByteArrayOutputStream payload = new ByteArrayOutputStream();
            writeBytes(payload, longBytes(mediaRequestId++, 8)); writeU32(payload, 0); writeU32(payload, code);
            sendMessage(hex("af01"), channel, payload.toByteArray(), nextRequest());
            JSObject result = new JSObject(); result.put("ok", true); call.resolve(result);
        } catch (Exception e) { call.reject(e.getMessage(), e); }
    }

    @PluginMethod
    public void sendText(PluginCall call) {
        String text = call.getString("text", "");
        try { sendTextInput(text); JSObject result = new JSObject(); result.put("ok", true); call.resolve(result); }
        catch (Exception e) { call.reject(e.getMessage(), e); }
    }

    @PluginMethod
    public void submitText(PluginCall call) {
        try {
            byte[] channel = requireChannel(12);
            ByteArrayOutputStream payload = new ByteArrayOutputStream();
            writeU32(payload, textSessionId); writeU32(payload, textVersion); writeU32(payload, 0); writeU32(payload, 0);
            sendMessage(hex("af35"), channel, payload.toByteArray(), nextRequest());
            textSessionActive = false;
            JSObject event = new JSObject(); event.put("active", false); notifyListeners("textSession", event);
            JSObject result = new JSObject(); result.put("ok", true); call.resolve(result);
        } catch (Exception e) { call.reject(e.getMessage(), e); }
    }

    @PluginMethod
    public void cancelText(PluginCall call) {
        try {
            byte[] channel = requireChannel(12);
            ByteArrayOutputStream payload = new ByteArrayOutputStream();
            writeU32(payload, textSessionId); writeU32(payload, textVersion); writeU32(payload, 0); writeU32(payload, 1);
            sendMessage(hex("af35"), channel, payload.toByteArray(), nextRequest());
            textSessionActive = false;
            JSObject event = new JSObject(); event.put("active", false); notifyListeners("textSession", event);
            JSObject result = new JSObject(); result.put("ok", true); call.resolve(result);
        } catch (Exception e) { call.reject(e.getMessage(), e); }
    }

    @PluginMethod
    public void powerOff(PluginCall call) {
        try {
            ByteArrayOutputStream payload = new ByteArrayOutputStream(); writeSgString(payload, getLiveId());
            sendMessage(hex("a039"), CORE_CHANNEL, payload.toByteArray(), nextRequest());
            Thread teardown = new Thread(() -> {
                try { Thread.sleep(1000); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
                disconnectInternal(false);
            }, "native-xbox-poweroff-teardown");
            teardown.setDaemon(true);
            teardown.start();
            JSObject result = new JSObject(); result.put("ok", true); call.resolve(result);
        } catch (Exception e) { call.reject(e.getMessage(), e); }
    }

    private JSONArray discoverConsoles(String requestedIp) throws Exception {
        DatagramSocket discovery = new DatagramSocket();
        try {
            discovery.setBroadcast(true);
            discovery.setSoTimeout(180);
            byte[] request = discoveryRequest();
            Map<String, JSONObject> found = new HashMap<>();
            if (requestedIp != null && !requestedIp.isEmpty()) {
                discovery.send(new DatagramPacket(request, request.length, InetAddress.getByName(requestedIp), PORT));
            } else {
                discovery.send(new DatagramPacket(request, request.length, InetAddress.getByName("255.255.255.255"), PORT));
                for (InetAddress address : subnetAddresses()) {
                    try { discovery.send(new DatagramPacket(request, request.length, address, PORT)); }
                    catch (Exception e) { Log.d(TAG, "Subnet probe skipped " + address); }
                }
            }
            long deadline = System.currentTimeMillis() + (requestedIp != null && !requestedIp.isEmpty() ? 2400 : 3000);
            byte[] buffer = new byte[8192];
            while (System.currentTimeMillis() < deadline) {
                try {
                    DatagramPacket response = new DatagramPacket(buffer, buffer.length);
                    discovery.receive(response);
                    JSONObject parsed = parseDiscovery(response.getData(), response.getLength(), response.getAddress());
                    if (parsed != null) found.put(parsed.getString("address"), parsed);
                } catch (SocketTimeoutException timeout) { /* continue until full discovery window */ }
            }
            JSONArray results = new JSONArray();
            for (JSONObject console : found.values()) results.put(console);
            return results;
        } finally {
            discovery.close();
        }

    }

    private byte[] discoveryRequest() throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        writeBytes(out, hex("dd00")); writeU16(out, 10); writeU16(out, 0);
        writeU32(out, 0); writeU16(out, 3); writeU16(out, 0); writeU16(out, 2);
        return out.toByteArray();
    }

    private JSONObject parseDiscovery(byte[] data, int length, InetAddress address) {
        try {
            if (length < 16 || data[0] != (byte) 0xdd || data[1] != 1) return null;
            ByteBuffer in = ByteBuffer.wrap(data, 0, length).order(ByteOrder.BIG_ENDIAN);
            in.position(4);
            int version = u16(in);
            if (version != 0 && version != 2) { u16(in); }
            in.position(in.position() + 4);
            in.getShort();
            String name = readSgString(in);
            String uuid = readSgString(in);
            in.getInt();
            int certificateLength = u16(in);
            if (certificateLength < 1 || certificateLength > in.remaining()) return null;
            byte[] certificate = new byte[certificateLength]; in.get(certificate);
            JSONObject result = new JSONObject();
            result.put("address", address.getHostAddress()); result.put("name", name); result.put("uuid", uuid);
            result.put("certificateHex", toHex(certificate));
            return result;
        } catch (Exception e) { Log.w(TAG, "Invalid SmartGlass discovery response from " + address, e); return null; }
    }

    private void prepareCrypto(byte[] certificateBytes) throws Exception {
        X509Certificate certificate = (X509Certificate) CertificateFactory.getInstance("X.509")
            .generateCertificate(new ByteArrayInputStream(certificateBytes));
        ECPublicKey consoleKey = (ECPublicKey) certificate.getPublicKey();
        KeyPairGenerator generator = KeyPairGenerator.getInstance("EC");
        generator.initialize(new ECGenParameterSpec("secp256r1"));
        KeyPair clientPair = generator.generateKeyPair();
        KeyAgreement agreement = KeyAgreement.getInstance("ECDH");
        agreement.init(clientPair.getPrivate());
        agreement.doPhase(consoleKey, true);
        byte[] shared = agreement.generateSecret();
        byte[] salted = concat(PRE_SALT, fixed32(shared), POST_SALT);
        byte[] secret = MessageDigest.getInstance("SHA-512").digest(salted);
        aesKey = Arrays.copyOfRange(secret, 0, 16);
        baseIv = Arrays.copyOfRange(secret, 16, 32);
        hmacKey = Arrays.copyOfRange(secret, 32, 64);
        publicKeyBytes = publicKeyRaw((ECPublicKey) clientPair.getPublic());
        String subject = certificate.getSubjectX500Principal().getName("RFC2253");
        // The reference SmartGlass client derives liveId from the certificate subject's /CN= value.
        liveId = subject.startsWith("CN=") ? subject.substring(3) : subject;
        int nextAttribute = liveId.indexOf(',');
        if (nextAttribute >= 0) liveId = liveId.substring(0, nextAttribute);
        liveId = liveId.replace("\\,", ",").replace("\\=", "=");
    }

    private byte[] publicKeyBytes;
    private String liveId = "";

    private void sendConnectRequest() throws Exception {
        byte[] guid = new byte[16]; new SecureRandom().nextBytes(guid);
        ByteArrayOutputStream plain = new ByteArrayOutputStream();
        writeSgString(plain, ""); writeSgString(plain, ""); writeU32(plain, 1); writeU32(plain, 0); writeU32(plain, 1);
        byte[] protectedPlain = plain.toByteArray();
        byte[] encrypted = aesEncrypt(pad16(protectedPlain), aesKey, baseIv);
        ByteArrayOutputStream prefix = new ByteArrayOutputStream();
        writeBytes(prefix, guid); writeU16(prefix, 0); writeBytes(prefix, publicKeyBytes); writeBytes(prefix, baseIv);
        byte[] clear = prefix.toByteArray();
        ByteArrayOutputStream packet = new ByteArrayOutputStream();
        writeBytes(packet, hex("cc00")); writeU16(packet, clear.length); writeU16(packet, protectedPlain.length); writeU16(packet, 2);
        writeBytes(packet, clear); writeBytes(packet, encrypted);
        byte[] unsigned = packet.toByteArray(); writeBytes(packet, hmac(unsigned));
        send(packet.toByteArray());
    }

    private void receiveLoop(CountDownLatch connectedLatch) {
        byte[] buffer = new byte[8192];
        while (receiving.get() && socket != null && !socket.isClosed()) {
            try {
                DatagramPacket packet = new DatagramPacket(buffer, buffer.length);
                socket.receive(packet);
                lastPacketAt = System.currentTimeMillis();
                byte[] data = Arrays.copyOf(packet.getData(), packet.getLength());
                if (data.length >= 2 && data[0] == (byte) 0xcc && data[1] == 1) {
                    try {
                        handleConnectResponse(data);
                        if (connected) connectedLatch.countDown();
                    } catch (Exception e) {
                        handshakeFailure = e.getMessage();
                        connectedLatch.countDown();
                        throw e;
                    }
                } else if (data.length >= 2 && data[0] == (byte) 0xd0 && data[1] == 0x0d) {
                    handleMessage(data);
                }
            } catch (SocketTimeoutException ignored) {
            } catch (Exception e) { if (receiving.get()) Log.e(TAG, "UDP receive failed", e); }
        }
    }

    private void handleConnectResponse(byte[] packet) throws Exception {
        ByteBuffer in = ByteBuffer.wrap(packet).order(ByteOrder.BIG_ENDIAN);
        in.position(2);
        int clearPayloadLength = u16(in);
        int protectedPayloadLength = u16(in);
        int version = u16(in);
        if (version != 2 || in.remaining() < 16 + 16 + 32) throw new Exception("Malformed connect response");
        byte[] responseIv = new byte[16];
        in.get(responseIv);
        int signatureOffset = packet.length - 32;
        byte[] receivedSignature = Arrays.copyOfRange(packet, signatureOffset, packet.length);
        byte[] expectedSignature = hmac(Arrays.copyOf(packet, signatureOffset));
        if (!MessageDigest.isEqual(expectedSignature, receivedSignature)) {
            throw new Exception("Xbox connect response HMAC verification failed");
        }
        int encryptedLength = signatureOffset - in.position();
        if (encryptedLength <= 0 || encryptedLength % 16 != 0) throw new Exception("Malformed encrypted connect response");
        byte[] encrypted = Arrays.copyOfRange(packet, in.position(), signatureOffset);
        byte[] plain = unpad16(aesDecrypt(encrypted, aesKey, responseIv));
        if (protectedPayloadLength >= 0) {
            if (plain.length < protectedPayloadLength) throw new Exception("Xbox returned a truncated connect response");
            plain = Arrays.copyOf(plain, protectedPayloadLength);
        }
        if (clearPayloadLength != 16 || plain.length < 8) throw new Exception("Xbox returned a truncated connect response");
        ByteBuffer result = ByteBuffer.wrap(plain).order(ByteOrder.BIG_ENDIAN);
        int connectResult = u16(result);
        u16(result);
        participantId = result.getInt();
        if (connectResult != 0) throw new Exception(connectError(connectResult));
        connected = true;
        notifyListeners("status", statusObject());
    }

    private void sendLocalJoin() throws Exception {
        ByteArrayOutputStream payload = new ByteArrayOutputStream();
        writeU16(payload, 3); writeU16(payload, 1080); writeU16(payload, 1920); writeU16(payload, 96); writeU16(payload, 96);
        writeBytes(payload, hex("ffffffffffffffff")); writeU32(payload, 15); writeU32(payload, 6); writeU32(payload, 2); writeSgString(payload, "Z-Remote-Android");
        sendMessage(hex("2003"), CORE_CHANNEL, payload.toByteArray(), nextRequest());
    }

    private void requestChannels() {
        for (int i = 0; i < CHANNELS.length; i++) {
            final int index = i;
            new Thread(() -> {
                String[] definition = CHANNELS[index];
                int requestId = Integer.parseInt(definition[1]);
                for (int attempt = 0; attempt < 6; attempt++) {
                    try {
                        if (attempt > 0) Thread.sleep(1200);
                        else Thread.sleep(160L * index);
                        if (!connected || hasChannel(requestId)) return;
                        ByteArrayOutputStream payload = new ByteArrayOutputStream();
                        writeU32(payload, requestId); writeU32(payload, 0);
                        writeBytes(payload, hex(definition[2])); writeU32(payload, 0);
                        sendMessage(hex("a026"), CORE_CHANNEL, payload.toByteArray(), nextRequest());
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                        return;
                    } catch (Exception e) {
                        Log.w(TAG, "Channel request attempt " + (attempt + 1) + " failed for " + definition[0], e);
                    }
                }
                if (connected && !hasChannel(requestId)) {
                    lastError = requestId == 10
                        ? "Xbox is connected, but the SystemInput channel did not open. Disconnect and retry; check Xbox remote-feature permissions."
                        : "Xbox did not open the optional " + definition[0] + " channel.";
                    notifyListeners("status", statusObject());
                }
            }, "native-xbox-channel-" + i).start();
        }
    }

    private void handleMessage(byte[] packet) throws Exception {
        // A SmartGlass message header is 26 bytes: type (2), payload length (2),
        // sequence (4), target (4), source (4), flags (2), and channel (8).
        if (packet.length < 74) return; // header + one AES block + HMAC-SHA256
        ByteBuffer in = ByteBuffer.wrap(packet).order(ByteOrder.BIG_ENDIAN);
        in.position(2); int payloadLen = u16(in); long seq = u32(in); int target = in.getInt(); in.getInt();
        if (target != participantId) return;
        byte[] flags = new byte[2]; in.get(flags); byte[] channel = new byte[8]; in.get(channel);
        sequenceNumber = Math.max(sequenceNumber, seq);
        byte[] signed = Arrays.copyOf(packet, packet.length - 32);
        byte[] expected = hmac(signed);
        byte[] got = Arrays.copyOfRange(packet, packet.length - 32, packet.length);
        if (!MessageDigest.isEqual(expected, got)) { Log.w(TAG, "Ignoring SmartGlass packet with invalid HMAC"); return; }
        byte[] nonce = aesEncrypt(Arrays.copyOfRange(packet, 0, 16), baseIv, new byte[16]);
        byte[] encrypted = Arrays.copyOfRange(packet, 26, packet.length - 32);
        byte[] clear = unpad16(aesDecrypt(encrypted, aesKey, nonce));
        int flag = ((flags[0] & 0xff) << 8) | (flags[1] & 0xff);
        if ((flags[0] & 0x20) != 0) sendAck(seq);
        if (flag == 0xa027 && clear.length >= 16) {
            ByteBuffer response = ByteBuffer.wrap(clear).order(ByteOrder.BIG_ENDIAN);
            int requestId = response.getInt(); byte[] channelId = new byte[8]; response.get(channelId); int result = response.getInt();
            if (result == 0) {
                synchronized (channels) { channels.put(requestId, channelId); }
                if (requestId == 10) lastError = null;
                notifyListeners("status", statusObject());
                Log.i(TAG, "Opened SmartGlass channel " + requestId);
            } else {
                lastError = "Xbox rejected " + channelName(requestId) + " channel (result " + result + ")";
                notifyListeners("status", statusObject());
                Log.w(TAG, "Xbox rejected channel " + requestId + " result=" + result);
            }
        } else if (flag == 0xaf2b) {
            if (clear.length >= 4) textSessionId = ByteBuffer.wrap(clear).order(ByteOrder.BIG_ENDIAN).getInt();
            textVersion = 0;
            textSessionActive = true;
            JSObject event = new JSObject(); event.put("active", true); event.put("sessionId", textSessionId);
            notifyListeners("textSession", event); notifyListeners("status", statusObject());
        } else if (flag == 0xaf2c && clear.length >= 8) {
            ByteBuffer textInput = ByteBuffer.wrap(clear).order(ByteOrder.BIG_ENDIAN);
            textSessionId = textInput.getInt();
            textInput.getInt(); // base version
            int submittedVersion = textInput.getInt();
            textVersion = submittedVersion;
            sendTextAck();
        }
    }

    private void startHeartbeat() {
        Thread current = new Thread(() -> {
            while (connected && !Thread.currentThread().isInterrupted()) {
                try {
                    Thread.sleep(2000);
                    long silentFor = System.currentTimeMillis() - lastPacketAt;
                    if (!connected) break;
                    if (silentFor > 30000) {
                        JSObject update = statusObject();
                        update.put("connectionStatus", "disconnected");
                        update.put("inputReady", false);
                        update.put("lastError", "Xbox SmartGlass heartbeat timed out");
                        connected = false;
                        receiving.set(false);
                        DatagramSocket expired = socket; socket = null;
                        if (expired != null) expired.close();
                        notifyListeners("status", update);
                        break;
                    }
                    if (silentFor >= 3000) sendHeartbeatAck();
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    break;
                } catch (Exception e) {
                    Log.w(TAG, "SmartGlass heartbeat failed", e);
                }
            }
        }, "native-xbox-heartbeat");
        current.setDaemon(true);
        heartbeatThread = current;
        current.start();
    }

    private void sendHeartbeatAck() throws Exception {
        ByteArrayOutputStream payload = new ByteArrayOutputStream();
        writeU32(payload, sequenceNumber); writeU32(payload, 0); writeU32(payload, 0);
        sendMessage(hex("a001"), CORE_CHANNEL, payload.toByteArray(), nextRequest());
    }

    private void sendTextInput(String text) throws Exception {
        byte[] channel = requireChannel(12);
        if (!textSessionActive) throw new Exception("Open an Xbox text field first");
        byte[] utf8 = text.getBytes(StandardCharsets.UTF_8);
        ByteArrayOutputStream payload = new ByteArrayOutputStream();
        writeU32(payload, textSessionId); writeU32(payload, textVersion); writeU32(payload, ++textVersion);
        writeU32(payload, utf8.length); writeI32(payload, -1); writeI32(payload, -1); writeU16(payload, 0); writeU32(payload, 0);
        writeSgString(payload, text);
        sendMessage(hex("af2c"), channel, payload.toByteArray(), nextRequest());
    }

    private void sendTextAck() throws Exception {
        byte[] channel = requireChannel(12); ByteArrayOutputStream payload = new ByteArrayOutputStream();
        writeU32(payload, textSessionId); writeU32(payload, textVersion);
        sendMessage(hex("af34"), channel, payload.toByteArray(), nextRequest());
    }

    private void sendAck(long receivedSequence) throws Exception {
        ByteArrayOutputStream payload = new ByteArrayOutputStream(); writeU32(payload, receivedSequence);
        writeU32(payload, 1); writeU32(payload, receivedSequence); writeU32(payload, 0);
        sendMessage(hex("8001"), CORE_CHANNEL, payload.toByteArray(), nextRequest());
    }

    private void sendGamepad() throws Exception {
        byte[] channel = requireChannel(10);
        ByteArrayOutputStream payload = new ByteArrayOutputStream();
        writeBytes(payload, gamepadTimestamp(System.currentTimeMillis())); writeU16(payload, (int) ((heldButtons | transientButtons) & 0xffff));
        writeFloat(payload, leftTrigger); writeFloat(payload, rightTrigger); writeFloat(payload, leftX); writeFloat(payload, leftY); writeFloat(payload, rightX); writeFloat(payload, rightY);
        sendMessage(hex("8f0a"), channel, payload.toByteArray(), nextRequest());
    }

    private void scheduleHeldButtonFailsafe(int mask, long token) {
        Thread release = new Thread(() -> {
            try {
                Thread.sleep(8000);
                synchronized (lock) {
                    if (heldButtonReleaseTokens.getOrDefault(mask, 0L) != token) return;
                    heldButtonReleaseTokens.remove(mask);
                    heldButtons &= ~mask;
                    if (connected) sendGamepad();
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            } catch (Exception e) {
                Log.w(TAG, "Held-button safety release failed", e);
            }
        }, "native-xbox-held-button-release");
        release.setDaemon(true);
        release.start();
    }

    private void sendMessage(byte[] flags, byte[] channel, byte[] payload, long req) throws Exception {
        if (!connected || socket == null || socket.isClosed()) throw new Exception("Not connected");
        ByteArrayOutputStream header = new ByteArrayOutputStream();
        writeBytes(header, hex("d00d")); writeU16(header, payload.length); writeU32(header, req);
        writeU32(header, 0); writeU32(header, participantId); writeBytes(header, flags); writeBytes(header, channel);
        byte[] headerBytes = header.toByteArray();
        byte[] encryptedIv = aesEncrypt(Arrays.copyOf(headerBytes, 16), baseIv, new byte[16]);
        byte[] encrypted = aesEncrypt(pad16(payload), aesKey, encryptedIv);
        byte[] body = concat(headerBytes, encrypted); byte[] signed = concat(body, hmac(body));
        send(signed);
    }

    private void send(byte[] bytes) throws Exception {
        DatagramSocket active = socket;
        InetAddress destination = xboxAddress;
        if (active == null || active.isClosed() || destination == null) throw new Exception("UDP socket is closed");
        active.send(new DatagramPacket(bytes, bytes.length, destination, PORT));
    }

    private byte[] requireChannel(int id) throws Exception {
        if (!connected) throw new Exception("Not connected");
        synchronized (channels) { byte[] channel = channels.get(id); if (channel == null) throw new Exception("Xbox input channel is still opening; wait a moment and try again"); return channel.clone(); }
    }
    private void requireInputChannel() throws Exception { requireChannel(10); }
    private long nextRequest() { synchronized (lock) { return requestNumber++; } }

    private JSObject statusObject() {
        JSObject result = new JSObject(); result.put("connectionStatus", connected ? "connected" : "disconnected");
        JSObject console = new JSObject(); console.put("ip", xboxAddress == null ? "" : xboxAddress.getHostAddress()); console.put("name", xboxName);
        result.put("connectedConsole", connected ? console : JSONObject.NULL); result.put("inputReady", hasChannel(10));
        result.put("lastError", lastError == null ? JSONObject.NULL : lastError);
        result.put("textSessionActive", textSessionActive); result.put("channelIds", channelStatus()); result.put("supportsNative", true);
        return result;
    }
    private boolean hasChannel(int id) { synchronized (channels) { return channels.containsKey(id); } }
    private static String channelName(int id) {
        for (String[] definition : CHANNELS) if (Integer.parseInt(definition[1]) == id) return definition[0];
        return "unknown";
    }
    private JSObject channelStatus() {
        JSObject result = new JSObject(); synchronized (channels) {
            for (String[] definition : CHANNELS) { int id = Integer.parseInt(definition[1]); byte[] value = channels.get(id); result.put(definition[0], value == null ? JSONObject.NULL : toHex(value)); }
        } return result;
    }

    private void disconnectInternal(boolean sendPacket) {
        synchronized (lock) {
            if (connected && sendPacket) {
                try { ByteArrayOutputStream payload = new ByteArrayOutputStream(); writeU32(payload, 4); writeU32(payload, 0); sendMessage(hex("802a"), CORE_CHANNEL, payload.toByteArray(), nextRequest()); }
                catch (Exception e) { Log.w(TAG, "Could not send disconnect frame", e); }
            }
            connected = false; receiving.set(false);
            if (heartbeatThread != null) { heartbeatThread.interrupt(); heartbeatThread = null; }
            if (socket != null) { socket.close(); socket = null; }
            xboxAddress = null; aesKey = null; baseIv = null; hmacKey = null; publicKeyBytes = null;
            heldButtons = 0; transientButtons = 0; buttonReleaseTokens.clear(); heldButtonReleaseTokens.clear(); leftX = leftY = rightX = rightY = leftTrigger = rightTrigger = 0;
            requestNumber = 1; sequenceNumber = 0; participantId = 0; textSessionActive = false; textSessionId = textVersion = 0; lastError = null;
            synchronized (channels) { channels.clear(); }
        }
        notifyListeners("status", statusObject());
    }

    private WifiManager.MulticastLock acquireMulticastLock() {
        try {
            WifiManager manager = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (manager == null) return null;
            WifiManager.MulticastLock result = manager.createMulticastLock("zremote-smartglass"); result.setReferenceCounted(false); result.acquire();
            return result;
        } catch (Exception e) { Log.w(TAG, "Multicast lock unavailable", e); return null; }
    }
    private void releaseMulticastLock(WifiManager.MulticastLock value) {
        try { if (value != null && value.isHeld()) value.release(); } catch (Exception ignored) { }
    }

    private Iterable<InetAddress> subnetAddresses() {
        try {
            Enumeration<NetworkInterface> networkInterfaces = NetworkInterface.getNetworkInterfaces();
            java.util.List<NetworkInterface> interfaces = new java.util.ArrayList<>();
            while (networkInterfaces.hasMoreElements()) {
                NetworkInterface ni = networkInterfaces.nextElement();
                if (ni.isUp() && !ni.isLoopback()) interfaces.add(ni);
            }
            Collections.sort(interfaces, (a, b) -> Boolean.compare(!isWifiInterface(a), !isWifiInterface(b)));

            java.util.List<InetAddress> output = new java.util.ArrayList<>();
            java.util.Set<String> seen = new java.util.HashSet<>();
            for (NetworkInterface ni : interfaces) {
                for (java.net.InterfaceAddress entry : ni.getInterfaceAddresses()) {
                    InetAddress address = entry.getAddress();
                    short prefix = entry.getNetworkPrefixLength();
                    if (!(address instanceof Inet4Address) || prefix < 24 || prefix > 30) continue;
                    byte[] raw = address.getAddress();
                    int ip = ByteBuffer.wrap(raw).getInt();
                    int mask = (int) (0xffffffffL << (32 - prefix));
                    int network = ip & mask;
                    int broadcast = network | ~mask;
                    int hosts = broadcast - network - 1;
                    if (hosts > MAX_SUBNET_PROBES) continue;
                    for (int candidate = network + 1; candidate < broadcast; candidate++) {
                        if (candidate == ip) continue;
                        InetAddress probe = InetAddress.getByAddress(ByteBuffer.allocate(4).putInt(candidate).array());
                        if (seen.add(probe.getHostAddress())) output.add(probe);
                        if (output.size() >= MAX_SUBNET_PROBES) return output;
                    }
                }
            }
            return output;
        } catch (Exception e) {
            Log.w(TAG, "Could not enumerate Wi-Fi subnet", e);
            return Collections.emptyList();
        }
    }

    private static boolean isWifiInterface(NetworkInterface networkInterface) {
        String name = networkInterface.getName().toLowerCase(java.util.Locale.US);
        return name.startsWith("wlan") || name.startsWith("wifi") || name.startsWith("swlan");
    }

    private String getLiveId() { return liveId == null ? "" : liveId; }
    private static int buttonMask(String button) {
        switch (button) {
            case "a": return 16; case "b": return 32; case "x": return 64; case "y": return 128;
            case "up": return 256; case "down": return 512; case "left": return 1024; case "right": return 2048;
            case "nexus": return 2; case "view": return 4; case "menu": return 8;
            case "lb": return 0x1000; case "rb": return 0x2000; case "ls": return 0x4000; case "rs": return 0x8000;
            default: return 0;
        }
    }
    private static int mediaCommand(String cmd) {
        switch (cmd) {
            case "play": return 2; case "pause": return 4; case "playpause": return 8; case "stop": return 16;
            case "record": return 32; case "next_track": return 64; case "prev_track": return 128;
            case "fast_forward": return 256; case "rewind": return 512; case "channel_up": return 1024; case "channel_down": return 2048;
            case "back": return 4096; case "view": return 8192; case "menu": return 16384; default: return 0;
        }
    }
    private static String connectError(int code) {
        switch (code) {
            case 1: return "Xbox login is pending; reconnect to complete it"; case 3: return "Xbox is configured to reject anonymous devices";
            case 4: return "Xbox device limit exceeded"; case 5: return "SmartGlass is disabled on the Xbox";
            case 6: return "Xbox user authentication failed"; case 9: return "Xbox requires sign-in"; default: return "Xbox rejected SmartGlass connection (code " + code + ")";
        }
    }
    private static byte[] publicKeyRaw(ECPublicKey key) {
        return concat(fixed32(key.getW().getAffineX().toByteArray()), fixed32(key.getW().getAffineY().toByteArray()));
    }
    private static byte[] fixed32(byte[] value) {
        byte[] out = new byte[32]; int len = Math.min(value.length, 32); System.arraycopy(value, value.length - len, out, 32 - len, len); return out;
    }
    private byte[] hmac(byte[] data) throws Exception { Mac mac = Mac.getInstance("HmacSHA256"); mac.init(new SecretKeySpec(hmacKey, "HmacSHA256")); return mac.doFinal(data); }
    private static byte[] aesEncrypt(byte[] data, byte[] key, byte[] iv) throws Exception { Cipher cipher = Cipher.getInstance("AES/CBC/NoPadding"); cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(key, "AES"), new IvParameterSpec(iv)); return cipher.doFinal(data); }
    private static byte[] aesDecrypt(byte[] data, byte[] key, byte[] iv) throws Exception { Cipher cipher = Cipher.getInstance("AES/CBC/NoPadding"); cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new IvParameterSpec(iv)); return cipher.doFinal(data); }
    private static byte[] pad16(byte[] data) { int pad = (16 - data.length % 16) % 16; if (pad == 0) return data; byte[] out = Arrays.copyOf(data, data.length + pad); Arrays.fill(out, data.length, out.length, (byte) pad); return out; }
    private static byte[] unpad16(byte[] data) { if (data.length == 0) return data; int pad = data[data.length - 1] & 0xff; if (pad > 0 && pad < 16 && pad <= data.length) { for (int i = data.length - pad; i < data.length; i++) if ((data[i] & 0xff) != pad) return data; return Arrays.copyOf(data, data.length - pad); } return data; }
    private static byte[] gamepadTimestamp(long millis) { String hexValue = "000" + millis; if ((hexValue.length() & 1) == 1) hexValue = "0" + hexValue; return Arrays.copyOfRange(hex(hexValue), Math.max(0, hex(hexValue).length - 8), hex(hexValue).length); }
    private static float clamp(float value, float min, float max) { return Math.max(min, Math.min(max, value)); }
    private static byte[] longBytes(long value, int bytes) { byte[] out = new byte[bytes]; for (int i = bytes - 1; i >= 0; i--) { out[i] = (byte) value; value >>>= 8; } return out; }
    private static byte[] concat(byte[]... values) { ByteArrayOutputStream out = new ByteArrayOutputStream(); for (byte[] value : values) try { out.write(value); } catch (Exception ignored) { } return out.toByteArray(); }
    private static byte[] hex(String value) { if (value == null || value.isEmpty()) return new byte[0]; int n = value.length(); if ((n & 1) != 0) value = "0" + value; byte[] out = new byte[value.length() / 2]; for (int i = 0; i < out.length; i++) out[i] = (byte) Integer.parseInt(value.substring(i * 2, i * 2 + 2), 16); return out; }
    private static String toHex(byte[] data) { StringBuilder out = new StringBuilder(data.length * 2); for (byte b : data) out.append(String.format(java.util.Locale.US, "%02x", b & 0xff)); return out.toString(); }
    private static void writeBytes(ByteArrayOutputStream out, byte[] bytes) { out.write(bytes, 0, bytes.length); }
    private static void writeU16(ByteArrayOutputStream out, int value) { out.write((value >>> 8) & 0xff); out.write(value & 0xff); }
    private static void writeU32(ByteArrayOutputStream out, long value) { out.write((int)(value >>> 24) & 0xff); out.write((int)(value >>> 16) & 0xff); out.write((int)(value >>> 8) & 0xff); out.write((int)value & 0xff); }
    private static void writeI32(ByteArrayOutputStream out, int value) { writeU32(out, value); }
    private static void writeFloat(ByteArrayOutputStream out, float value) { writeBytes(out, ByteBuffer.allocate(4).order(ByteOrder.BIG_ENDIAN).putFloat(value).array()); }
    private static void writeSgString(ByteArrayOutputStream out, String value) { byte[] bytes = value.getBytes(StandardCharsets.UTF_8); writeU16(out, bytes.length); writeBytes(out, bytes); out.write(0); }
    private static int u16(ByteBuffer in) { return in.getShort() & 0xffff; }
    private static long u32(ByteBuffer in) { return in.getInt() & 0xffffffffL; }
    private static String readSgString(ByteBuffer in) throws Exception { int len = u16(in); if (len > in.remaining()) throw new Exception("Invalid SmartGlass string"); byte[] bytes = new byte[len]; in.get(bytes); if (in.hasRemaining()) in.get(); return new String(bytes, StandardCharsets.UTF_8); }
}
