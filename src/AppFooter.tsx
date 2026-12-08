import * as stylex from '@stylexjs/stylex'
import { styles } from './appStyles'

export function AppFooter() {
  return <footer {...stylex.props(styles.loginFooter)}>
    <span>Sistema Mamba - Desarrollado por Yoe</span>
    <a {...stylex.props(styles.footerLink)} href="https://supabase.com/privacy">Privacidad</a>
  </footer>
}
