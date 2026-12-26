export type Side = 'front' | 'back';
export type Zone = 'body' | 'sleeves' | 'hood' | 'all';
export type Look = 'original' | 'stencil' | 'duotone' | 'lineart' | 'poster' | 'mono' | 'pixel';
export type Tech =
  | 'inlay' | 'jacquard' | 'print' | 'screen' | 'halftone' | 'cracked' | 'puff' | 'embroidery' | 'chenille'
  | 'applique' | 'patch' | 'emboss' | 'deboss' | 'foil' | 'rhinestone' | 'bleach';
export type Fabric = 'jersey' | 'fleece' | 'rib' | 'twill' | 'mesh' | 'nylon' | 'leather' | 'knit';
export type Wash = 'none' | 'heather' | 'pigment' | 'acid' | 'dip' | 'stripe';
export type Family =
  | 'tee' | 'croptee' | 'longsleeve' | 'tank' | 'polo' | 'jersey' | 'hoodie' | 'ziphoodie' | 'crewneck' | 'jacket'
  | 'varsity' | 'dress' | 'bra' | 'pants' | 'leggings' | 'shorts' | 'skirt' | 'cap' | 'bucket' | 'beanie' | 'tote' | 'bag' | 'socks';

export interface Brand {
  id: string; name: string; tagline: string; story: string; colors: string[]; font: string;
  logoId?: string; tier: 'value' | 'core' | 'premium' | 'luxury'; created: number;
}
export interface Layer {
  id: string; kind: 'image' | 'text'; name: string; side: Side; zone: Zone;
  artId?: string; text?: string; font?: string; color?: string; arch?: number;
  look: Look; tech: Tech; inks: number; border: string; removeBg: boolean;
  x: number; y: number; w: number; rot: number; hidden?: boolean;
}
export type Status = 'idea' | 'sample' | 'approved' | 'live';
export interface Design {
  id: string; brandId: string; collabId?: string; name: string; family: Family; photoId?: string;
  colors: { body: string; sleeve: string; trim: string }; fabric: Fabric; wash: Wash; blankId?: number;
  layers: Layer[]; qty: number; retail: number; blankCost?: number; status: Status; thumb?: string; updated: number;
}
export interface Collab {
  id: string; name: string; a: string; b: string; splitA: number; units: number;
  okA: boolean; okB: boolean; notes: string; created: number;
}
export interface Blank {
  id: number; family: Family; brand: string; model: string; title: string; from: number; to: number;
  colors: [string, string][]; sizes: string[]; material: string; techniques: string[]; regions: string[];
  placements: string[]; extra: Record<string, number>; weight: string | null;
}
