import React from 'react'
import { isChunkLoadError, reloadForNewVersion } from '../utils/chunkReload'

// Never leave a blank screen: if a page fails to load, offer a reload
export default class PageErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error) {
    console.error('Page failed to load:', error)
    if (isChunkLoadError(error)) reloadForNewVersion()
  }

  componentDidUpdate(prevProps) {
    // moving to another page clears the error
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) this.setState({ error: null })
  }

  render() {
    if (!this.state.error) return this.props.children
    const update = isChunkLoadError(this.state.error)
    return (
      <div data-testid="page-error" style={{ minHeight: '100vh', background: '#000', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, textAlign: 'center' }}>
        <div style={{ maxWidth: 440 }}>
          <h1 style={{ fontSize: 24, marginBottom: 12, color: '#FF5500' }}>
            {update ? 'The website was just updated' : 'This page could not load'}
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.75)', lineHeight: 1.6, marginBottom: 24 }}>
            {update ? 'Please reload to get the latest version.' : 'Please reload the page. If it keeps happening, try again in a minute.'}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{ background: '#FF5500', color: '#fff', border: 'none', borderRadius: 8, padding: '12px 28px', fontWeight: 700, cursor: 'pointer', fontSize: 15 }}
          >
            Reload page
          </button>
        </div>
      </div>
    )
  }
}
