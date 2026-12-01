import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'

// NOTE: sandboxed preloads may only require('electron'), so the relay
// allow-list is duplicated here rather than imported from ./shared.
const RELAY = new Set(['sync:playback', 'sync:settings', 'sync:request', 'sync:appearance'])

type Listener = (payload: unknown) => void

const api = {
  platform: process.platform,
  role: (new URLSearchParams(location.search).get('role') ?? 'main') as 'main' | 'overlay' | 'cinema',

  window: {
    minimize: () => ipcRenderer.send('win:minimize'),
    toggleMaximize: () => ipcRenderer.send('win:toggle-maximize'),
    close: () => ipcRenderer.send('win:close'),
    setFullScreen: (on: boolean) => ipcRenderer.send('win:fullscreen', Boolean(on)),
    onState: (cb: (s: { maximized: boolean; fullscreen: boolean }) => void) => {
      const h = (_e: IpcRendererEvent, s: { maximized: boolean; fullscreen: boolean }) => cb(s)
      ipcRenderer.on('win:state', h)
      return () => ipcRenderer.removeListener('win:state', h)
    },
  },

  displays: (): Promise<unknown> => ipcRenderer.invoke('displays:list'),

  overlay: {
    open: (placement: unknown) => ipcRenderer.invoke('overlay:open', placement),
    close: () => ipcRenderer.invoke('overlay:close'),
    place: (placement: unknown) => ipcRenderer.send('overlay:place', placement),
    onClosed: (cb: () => void) => {
      const h = () => cb()
      ipcRenderer.on('overlay:closed', h)
      return () => ipcRenderer.removeListener('overlay:closed', h)
    },
  },

  keepAwake: (on: boolean) => ipcRenderer.send('power:keep-awake', Boolean(on)),

  onTrayCommand: (cb: (command: string) => void) => {
    const h = (_e: IpcRendererEvent, command: unknown) => typeof command === 'string' && cb(command)
    ipcRenderer.on('tray:command', h)
    return () => ipcRenderer.removeListener('tray:command', h)
  },

  media: {
    setSource: (source: string) => ipcRenderer.send('media:set-source', source),
    getState: (): Promise<unknown> => ipcRenderer.invoke('media:get-state'),
    command: (cmd: string) => ipcRenderer.send('media:command', cmd),
    onState: (cb: (state: unknown) => void) => {
      const h = (_e: IpcRendererEvent, st: unknown) => cb(st)
      ipcRenderer.on('media:state', h)
      return () => ipcRenderer.removeListener('media:state', h)
    },
  },

  cinema: {
    open: (displayId: number | null): Promise<unknown> => ipcRenderer.invoke('cinema:open', displayId),
    close: (): Promise<unknown> => ipcRenderer.invoke('cinema:close'),
    isOpen: (): Promise<unknown> => ipcRenderer.invoke('cinema:is-open'),
    onClosed: (cb: () => void) => {
      const h = () => cb()
      ipcRenderer.on('cinema:closed', h)
      return () => ipcRenderer.removeListener('cinema:closed', h)
    },
  },

  themeFile: {
    save: (name: string, json: string): Promise<unknown> => ipcRenderer.invoke('theme:export', name, json),
    open: (): Promise<unknown> => ipcRenderer.invoke('theme:import'),
  },

  audio: {
    arm: (): Promise<unknown> => ipcRenderer.invoke('audio:arm'),
  },

  lyrics: {
    get: (query: unknown): Promise<unknown> => ipcRenderer.invoke('lyrics:get', query),
    clearCache: (): Promise<unknown> => ipcRenderer.invoke('lyrics:clear-cache'),
  },

  relay: {
    send: (channel: string, payload: unknown) => {
      if (RELAY.has(channel)) ipcRenderer.send('relay', channel, payload)
    },
    on: (channel: string, cb: Listener) => {
      if (!RELAY.has(channel)) return () => {}
      const h = (_e: IpcRendererEvent, ch: string, payload: unknown) => {
        if (ch === channel) cb(payload)
      }
      ipcRenderer.on('relay', h)
      return () => ipcRenderer.removeListener('relay', h)
    },
  },
}

contextBridge.exposeInMainWorld('desktop', api)
