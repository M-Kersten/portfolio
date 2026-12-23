import { Component, type ReactNode } from 'react';

/** Anything the WebGL stack throws — no context for the renderer, a chunk that
 *  won't load, an error inside the scene, the effect composer choking on a lost
 *  context — lands on the picture that stands in for it (`fallback`: the poster
 *  on the front page, nothing in the gift shop, where the picture is up
 *  already). Uncaught, a render error unmounts the whole app and leaves a blank
 *  page. */
export class SceneBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.warn('The 3D scene hit an error; showing the still picture instead.', error);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
