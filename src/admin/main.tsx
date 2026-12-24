import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { initAssertion } from '../api/assertion'
import { reportHeight } from '../shared/embed'
import '../styles.css'
import { AdminApp } from './AdminApp'

initAssertion()
createRoot(document.getElementById('root')!).render(<StrictMode><AdminApp /></StrictMode>)
reportHeight()
