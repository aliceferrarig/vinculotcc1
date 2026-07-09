import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './hooks/AuthContext'
import './index.css'

// Libera as transições só depois que o primeiro frame foi pintado.
requestAnimationFrame(() => requestAnimationFrame(() => {
  document.documentElement.classList.remove('theme-init')
}))

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><BrowserRouter><AuthProvider><App/></AuthProvider></BrowserRouter></React.StrictMode>)
