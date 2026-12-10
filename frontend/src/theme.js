// The app's look, in one place: colours, corner rounding, fonts, and small adjustments to MUI
// components. Every page uses these values through MUI, so the design stays consistent.
import { createTheme } from '@mui/material/styles'

// The dark tile/button gradient from the design (active menu item, icon tiles, main buttons).
export const darkGradient = 'linear-gradient(195deg, #42424a, #191919)'

// Chart colours for the two series on the dashboard. Checked with a colour-vision validator:
// they stay distinguishable for colour-blind readers. The orange is a little light on white,
// so every chart also has a legend and a table view.
export const chartColors = { receipts: '#257de0', issues: '#f47230' }

const cardShadow = '0 2px 6px rgba(0, 0, 0, 0.06), 0 1px 2px rgba(0, 0, 0, 0.04)'

const theme = createTheme({
  palette: {
    primary: { main: '#262626', contrastText: '#ffffff' },
    success: { main: '#43a047', contrastText: '#ffffff' },
    warning: { main: '#ef6c00', contrastText: '#ffffff' },
    error: { main: '#e53935' },
    info: { main: '#1a73e8' },
    background: { default: '#f0f2f5', paper: '#ffffff' },
    text: { primary: '#262626', secondary: '#6b6b6b' },
    divider: '#e7e7e7',
  },
  shape: { borderRadius: 8 },
  typography: {
    fontFamily: 'Roboto, "Helvetica Neue", Arial, sans-serif',
    h4: { fontWeight: 700, fontSize: '1.85rem' },
    h5: { fontWeight: 700 },
    h6: { fontWeight: 700, fontSize: '1.05rem' },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: { root: { borderRadius: 12, boxShadow: cardShadow } },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        containedPrimary: {
          backgroundImage: darkGradient,
          boxShadow: '0 3px 8px rgba(0, 0, 0, 0.2)',
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        head: {
          fontSize: 11.5,
          fontWeight: 700,
          letterSpacing: '0.04em',
          textTransform: 'uppercase',
          color: '#6b6b6b',
          whiteSpace: 'nowrap',
        },
      },
    },
    MuiChip: { styleOverrides: { root: { fontWeight: 600 } } },
    MuiDialogTitle: { styleOverrides: { root: { fontWeight: 700 } } },
    MuiTooltip: { defaultProps: { arrow: true } },
  },
})

export default theme
