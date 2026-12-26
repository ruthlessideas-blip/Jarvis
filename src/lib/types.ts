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
export type PieceKind = 'left' | 'right' | 'upper' | 'lower' | 'diagonal' | 'center' | 'panels' | 'sleeves' | 'sleeveL' | 'sleeveR' | 'hood' | 'under';
export interface Colors { body: string; sleeve: string; trim: string }
/** Another garment sewn onto the main one. */
export interface Piece { id: string; family: Family; colors: Colors; fabric: Fabric; wash: Wash; kind: PieceKind; pos: number; angle: number }
export type Finish = 'clean' | 'flatlock' | 'overlock' | 'raw' | 'tape';
export interface Design {
  id: string; brandId: string; collabId?: string; name: string; family: Family; photoId?: string;
  colors: Colors; fabric: Fabric; wash: Wash; blankId?: number;
  layers: Layer[]; qty: number; retail: number; blankCost?: number; status: Status; thumb?: string; tv?: number; updated: number;
  pieces?: Piece[]; seam?: { finish: Finish; thread: string }; model?: string; extras?: string[]; badge?: string;
  /** Set once the design is in print on demand mode. */
  pod?: { site?: string; link?: string; sent?: string }; dream?: string;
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
