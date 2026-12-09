import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import '@fontsource-variable/inter'
import '@fontsource-variable/manrope'
import './index.css'
import App from './App'
import { FavoritesProvider } from './context/FavoritesContext'
import { FootballDataProvider } from './context/FootballDataContext'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <MotionConfig reducedMotion="user">
        <FootballDataProvider>
          <FavoritesProvider>
            <App />
          </FavoritesProvider>
        </FootballDataProvider>
      </MotionConfig>
    </BrowserRouter>
  </React.StrictMode>,
)
