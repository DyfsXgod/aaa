import { Component, type ErrorInfo, type ReactNode } from 'react'
import { DataError } from './DataState'

interface RouteErrorBoundaryProps {
  children: ReactNode
  resetKey?: string
  fullPage?: boolean
}

interface RouteErrorBoundaryState {
  error: Error | null
  resetKey?: string
}

/**
 * Catches lazy route/data render failures (for example a failed chunk request)
 * and renders a clear retry action instead of an endless Suspense spinner or a
 * blank screen. Retry is always user-initiated, so a failing server can never
 * trigger an automatic reload loop.
 */
export class RouteErrorBoundary extends Component<
  RouteErrorBoundaryProps,
  RouteErrorBoundaryState
> {
  state: RouteErrorBoundaryState = {
    error: null,
    resetKey: this.props.resetKey,
  }

  static getDerivedStateFromError(error: Error): Partial<RouteErrorBoundaryState> {
    return { error }
  }

  static getDerivedStateFromProps(
    props: RouteErrorBoundaryProps,
    state: RouteErrorBoundaryState,
  ): Partial<RouteErrorBoundaryState> | null {
    if (props.resetKey !== state.resetKey) {
      return { error: null, resetKey: props.resetKey }
    }
    return null
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[route] failed to render', error, info.componentStack)
  }

  render() {
    if (this.state.error) {
      return <DataError fullPage={this.props.fullPage} />
    }
    return this.props.children
  }
}
