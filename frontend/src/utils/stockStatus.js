// Words and colours for an item's stock state and for each kind of movement, shared by every page
// so "Low stock" looks the same everywhere. Colours always come with a text label, never alone.

// The brief's rule: an item needs attention when its total on hand is at or below its reorder level.
export function stockStatus({ archived_at: archivedAt, on_hand: onHand, reorder_level: reorderLevel }) {
  if (archivedAt) {
    return { label: 'Archived', color: 'default' }
  }
  if (onHand === 0) {
    return { label: 'Out of stock', color: 'error' }
  }
  if (onHand <= reorderLevel) {
    return { label: 'Low stock', color: 'warning' }
  }
  return { label: 'In stock', color: 'success' }
}

export const MOVEMENT_KINDS = {
  receipt: {
    label: 'Receipt',
    color: 'success',
    help: 'Stock arrives at a location, e.g. a delivery from a supplier.',
  },
  issue: {
    label: 'Issue',
    color: 'warning',
    help: 'Stock leaves a location, e.g. used on a job or sold.',
  },
  transfer: {
    label: 'Transfer',
    color: 'info',
    help: 'Stock moves from one location to another. The total does not change.',
  },
  adjustment: {
    label: 'Adjustment',
    color: 'secondary',
    help: 'Corrects the count after a stock check: stock found, or lost or damaged. Managers only.',
  },
}

// How a movement changes the item's TOTAL across all locations. A transfer only moves stock.
export function totalChange(movement) {
  switch (movement.kind) {
    case 'receipt':
      return movement.quantity
    case 'issue':
      return -movement.quantity
    case 'adjustment':
      return movement.quantity // already signed: + found, - lost or damaged
    default:
      return 0
  }
}
