import Chip from '@mui/material/Chip'
import { stockStatus } from '../utils/stockStatus'

// "In stock" / "Low stock" / "Out of stock" / "Archived" for an item with on_hand,
// reorder_level and archived_at.
export default function StatusChip({ item, size = 'small' }) {
  const { label, color } = stockStatus(item)
  return <Chip label={label} color={color} size={size} variant={color === 'default' ? 'outlined' : 'filled'} />
}
