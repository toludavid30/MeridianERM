import { Suspense, type ReactNode } from 'react'
import {
  createBrowserRouter,
  redirect,
  type LoaderFunctionArgs,
  type RouteObject,
} from 'react-router-dom'
import { AuthPage } from '../features/auth/AuthPage'
import { RequireAuth } from '../features/auth/RequireAuth'
import { ComparePage } from '../features/compare/ComparePage'
import { LandingPage } from '../features/landing/LandingPage'
import { MethodsPage } from '../features/methods/MethodsPage'
import { RunMonitorPage } from '../features/runs/RunMonitorPage'
import { SupplyChainPage } from '../features/supply/SupplyChainPage'
import { NumericIdSchema, RunIdSchema, parseIdsParam } from '../lib/ids'
import { AppShell } from './AppShell'
import { ErrorBoundary } from './ErrorBoundary'
import {
  EnergyPage,
  MarketPage,
  OverviewPage,
  ScenarioBuilderPage,
  ScenarioListPage,
} from './LazyPages'
import { NotFound } from './NotFound'
import { ResultsLayout } from './ResultsLayout'

function validateRunId(value: string | undefined): string {
  const parsed = RunIdSchema.safeParse(value)
  if (!parsed.success) throw redirect('/')
  return parsed.data
}

function runIdLoader({ params }: LoaderFunctionArgs): null {
  validateRunId(params.runId)
  return null
}

function optionalRunIdLoader({ params }: LoaderFunctionArgs): null {
  if (params.runId !== undefined) validateRunId(params.runId)
  return null
}

function runMonitorLoader({ params }: LoaderFunctionArgs): null {
  validateRunId(params.id)
  return null
}

function scenarioLoader({ params }: LoaderFunctionArgs): null {
  const parsed = NumericIdSchema.safeParse(params.id)
  if (!parsed.success) throw redirect('/')
  return null
}

function compareLoader({ request }: LoaderFunctionArgs): ReturnType<typeof parseIdsParam> {
  const searchParams = new URL(request.url).searchParams
  const rawIds = searchParams.getAll('ids')
  const raw = rawIds.length > 1 ? rawIds.join(',') : rawIds[0]
  return parseIdsParam(raw)
}

function lazyPage(page: ReactNode) {
  return (
    <Suspense fallback={<p className="p-2 text-sm">Loading…</p>}>{page}</Suspense>
  )
}

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppShell />,
    errorElement: <ErrorBoundary />,
    children: [
      { index: true, element: <LandingPage /> },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <ResultsLayout />,
            children: [
              {
                path: 'overview/:runId?',
                loader: optionalRunIdLoader,
                element: lazyPage(<OverviewPage />),
              },
              {
                path: 'supply/:runId',
                loader: runIdLoader,
                element: <SupplyChainPage />,
              },
              {
                path: 'energy/:runId',
                loader: runIdLoader,
                element: lazyPage(<EnergyPage />),
              },
              {
                path: 'market/:runId',
                loader: runIdLoader,
                element: lazyPage(<MarketPage />),
              },
              {
                path: 'compare',
                loader: compareLoader,
                element: <ComparePage />,
              },
              { path: 'methods', element: <MethodsPage /> },
            ],
          },
          {
            path: 'scenarios',
            element: lazyPage(<ScenarioListPage />),
          },
          {
            path: 'scenarios/:id',
            loader: scenarioLoader,
            element: lazyPage(<ScenarioBuilderPage />),
          },
          {
            path: 'runs/:id/monitor',
            loader: runMonitorLoader,
            element: <RunMonitorPage />,
          },
        ],
      },
      { path: 'login', element: <AuthPage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]

export const router = createBrowserRouter(routes)
