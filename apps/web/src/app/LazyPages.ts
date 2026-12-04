import { lazy } from 'react'

// Route-level code splitting for heavy screens: the Overview pulls in Chart.js,
// so it stays out of the landing bundle. Energy/Market are async for the same
// reason (product_design.md §6.1). The named export is mapped to a default.
export const OverviewPage = lazy(() =>
  import('../features/overview/OverviewPage').then((module) => ({
    default: module.OverviewPage,
  })),
)

export const EnergyPage = lazy(() => import('../features/energy/EnergyPage'))
export const MarketPage = lazy(() => import('../features/market/MarketPage'))

// The Builder is a large grouped form, so it stays out of the entry bundle too.
export const ScenarioListPage = lazy(() =>
  import('../features/scenario-builder/ScenarioListPage').then((module) => ({
    default: module.ScenarioListPage,
  })),
)

export const ScenarioBuilderPage = lazy(() =>
  import('../features/scenario-builder/ScenarioBuilderPage').then((module) => ({
    default: module.ScenarioBuilderPage,
  })),
)
