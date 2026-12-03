import { mountRiftBossRoom, type RiftRoomHandle } from './mountRiftBossRoom'
import './demo.css'

const root = document.querySelector('#app')
if (!(root instanceof HTMLElement)) {
  throw new Error('Missing #app')
}

const room = mountRiftBossRoom(root)

declare global {
  interface Window {
    __rift?: RiftRoomHandle
  }
}

window.__rift = room
