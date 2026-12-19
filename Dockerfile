FROM node:20-alpine AS build
WORKDIR /app
COPY client/package.json ./client/package.json
RUN cd client && npm install
COPY client ./client
RUN cd client && npm run build

FROM node:20-alpine
WORKDIR /app
COPY server/package.json ./server/package.json
RUN cd server && npm install --omit=dev
COPY server ./server
COPY --from=build /app/client/dist ./client/dist
ENV PORT=3000
EXPOSE 3000
CMD ["node", "server/src/index.js"]
