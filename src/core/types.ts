import type { Preferences } from './suggestions';

export interface Destination {
  id: string;
  name: string;
  command?: string;
  aliases: string[];
  path: string;
  context?: 'repository' | 'mailbox' | 'profile';
  hint?: string;
  createsOnOpen?: boolean;
  origin?: string;
}

export interface Service {
  id: string;
  name: string;
  origin: string;
  aliases: string[];
  destinations: Destination[];
}

export interface Catalog {
  version: 1;
  services: Service[];
}

export const serverIds = [
  'jira',
  'sonarr',
  'radarr',
  'prowlarr',
  'jellyfin',
  'sabnzbd',
  'seerr',
  'homeassistant',
  'portainer',
  'proxmox',
  'nginx',
  'calibre',
  'lidarr',
  'bazarr',
  'qbittorrent',
  'synology',
  'immich',
  'uptimekuma',
  'grafana',
] as const;
export type ServerId = (typeof serverIds)[number];

export function isServerId(id: string): id is ServerId {
  return serverIds.some((key) => key === id);
}

export type Shortcut = {
  id: string;
  name: string;
  url: string;
} & ({ kind: 'link' | 'project' } | { kind: 'server'; service: ServerId });

export interface Settings {
  saved: Shortcut[];
  prefs: Preferences;
  unavailable: number;
  username: string;
  defaultMarket: string;
  learningConfigured: boolean;
}

export function shortcutCount(services: Service[]) {
  return services.reduce((count, site) => count + site.destinations.length, 0);
}
