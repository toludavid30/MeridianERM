import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js'
import { CHART_PALETTE } from '../../theme/palette'

// Register only the controllers/elements the four charts use. Importing this
// module is the single Chart.js setup point.
Chart.register(
  BarController,
  BarElement,
  CategoryScale,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Filler,
  Tooltip,
  Legend,
)

Chart.defaults.color = CHART_PALETTE.text
Chart.defaults.borderColor = CHART_PALETTE.grid
Chart.defaults.font.family = 'Inter, system-ui, -apple-system, sans-serif'
