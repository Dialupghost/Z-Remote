import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)

// Handle bfcache resume on Android WebView
window.addEventListener('zremote-resume', () => {
  console.log('[Z-Remote] app resumed, re-checking connection')
})
