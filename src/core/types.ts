export interface Destination {
  id: string;
  name: string;
  aliases: string[];
  path: string;
  context?: 'repository' | 'mailbox';
  requiresSignIn?: boolean;
}

export interface Service {
  id: string;
  name: string;
  origin: string;
  destinations: Destination[];
}

export interface Catalog {
  version: 1;
  services: Service[];
}

export interface Shortcut {
  id: string;
  name: string;
  kind: 'link' | 'project';
  url: string;
}
