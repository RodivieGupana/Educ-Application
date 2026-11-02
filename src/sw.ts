/// <reference lib="webworker" />

import { clientsClaim } from 'workbox-core'
import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute, type PrecacheEntry } from 'workbox-precaching'
import { NavigationRoute, registerRoute, setCatchHandler } from 'workbox-routing'
import { NetworkOnly } from 'workbox-strategies'

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<PrecacheEntry | string> }

self.skipWaiting()
clientsClaim()
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)

const privateRequest = ({ url }: { url: URL }) => url.origin === self.location.origin && (url.pathname.startsWith('/api/') || url.pathname.startsWith('/media/'))
registerRoute(privateRequest, new NetworkOnly(), 'GET')
registerRoute(new NavigationRoute(new NetworkOnly(), { denylist: [/^\/api\//, /^\/media\//] }))

setCatchHandler(async ({ event }) => {
  const request = 'request' in event ? (event as FetchEvent).request : null
  if (request?.mode === 'navigate') return (await matchPrecache('/offline.html')) ?? Response.error()
  return Response.error()
})
