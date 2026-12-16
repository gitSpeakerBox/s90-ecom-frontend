import { Link } from 'react-router-dom'
import { BRAND_LOGO, BRAND_NAME } from '../../constants/brand'
import './Logo.css'

interface LogoProps {
  className?: string
}

export const Logo = ({ className = '' }: LogoProps) => {
  return (
    <Link to="/" className={`site-logo ${className}`} aria-label={`${BRAND_NAME} Homepage`}>
      <span className="site-logo-bold">{BRAND_LOGO.bold}</span>
      <span className="site-logo-light">{BRAND_LOGO.light}</span>
    </Link>
  )
}

