export interface Destination {
  id: string;
  name: string;
  aliases: string[];
  path: string;
  context?: 'repository' | 'mailbox';
  hint?: string;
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
