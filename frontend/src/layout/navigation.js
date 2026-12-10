// The side menu. Adding a page to the menu means adding one line here (and its route in App.jsx).
import CategoryOutlined from '@mui/icons-material/CategoryOutlined'
import DashboardOutlined from '@mui/icons-material/DashboardOutlined'
import GroupOutlined from '@mui/icons-material/GroupOutlined'
import ImportExportOutlined from '@mui/icons-material/ImportExportOutlined'
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined'
import NotificationsActiveOutlined from '@mui/icons-material/NotificationsActiveOutlined'
import WarehouseOutlined from '@mui/icons-material/WarehouseOutlined'

export const MAIN_LINKS = [
  { to: '/', label: 'Dashboard', icon: DashboardOutlined, end: true },
  { to: '/items', label: 'Items', icon: Inventory2Outlined },
  { to: '/alerts', label: 'Low-stock alerts', icon: NotificationsActiveOutlined, showAlertCount: true },
  { to: '/import-export', label: 'Import / export', icon: ImportExportOutlined },
]

// Shown to managers only.
export const MANAGE_LINKS = [
  { to: '/manage/categories', label: 'Categories', icon: CategoryOutlined },
  { to: '/manage/locations', label: 'Locations', icon: WarehouseOutlined },
  { to: '/manage/staff', label: 'Staff & access', icon: GroupOutlined },
]
