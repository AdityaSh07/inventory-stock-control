import { Suspense, useState } from 'react'
import { Outlet } from 'react-router'
import Box from '@mui/material/Box'
import Drawer from '@mui/material/Drawer'
import AlertCountProvider from '../alerts/AlertCountProvider'
import CenteredSpinner from '../components/CenteredSpinner'
import Sidebar from './Sidebar'
import TopBar from './TopBar'

const SIDEBAR_WIDTH = 264

// A floating white panel, as in the design.
const paperStyle = {
  '& .MuiDrawer-paper': {
    width: SIDEBAR_WIDTH,
    boxSizing: 'border-box',
    border: 'none',
    borderRadius: 3,
    m: 1.5,
    height: 'calc(100% - 24px)',
    boxShadow: '0 2px 12px rgba(0, 0, 0, 0.06)',
  },
}

// The frame around every signed-in page: the menu on the left (a slide-in panel on small
// screens), the top bar, and the page itself (<Outlet />).
export default function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)

  return (
    <AlertCountProvider>
      <Box sx={{ display: 'flex', minHeight: '100vh' }}>
        <Drawer variant="permanent" sx={{ display: { xs: 'none', md: 'block' }, ...paperStyle }} open>
          <Sidebar />
        </Drawer>
        <Drawer
          variant="temporary"
          open={menuOpen}
          onClose={closeMenu}
          sx={{ display: { xs: 'block', md: 'none' }, ...paperStyle }}
          slotProps={{ root: { keepMounted: true } }}
        >
          <Sidebar onNavigate={closeMenu} />
        </Drawer>

        <Box
          sx={{
            flexGrow: 1,
            minWidth: 0,
            ml: { md: `${SIDEBAR_WIDTH + 24}px` },
            px: { xs: 2, sm: 3 },
            py: 2,
          }}
        >
          <TopBar onOpenMenu={() => setMenuOpen(true)} />
          <Box component="main">
            <Suspense fallback={<CenteredSpinner />}>
              <Outlet />
            </Suspense>
          </Box>
        </Box>
      </Box>
    </AlertCountProvider>
  )
}
