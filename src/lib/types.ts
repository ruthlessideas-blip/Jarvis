export type Side = 'front' | 'back';
/** What the studio shows. Everything but front and back is a close-up of the same garment. */
export type View = Side | 'sleeveL' | 'sleeveR' | 'neck' | 'hem';
export type Zone = 'body' | 'sleeves' | 'hood' | 'all' | 'neck';
export type Look = 'original' | 'stencil' | 'duotone' | 'lineart' | 'poster' | 'mono' | 'pixel';
export type Tech =
  | 'inlay' | 'jacquard' | 'print' | 'dtf' | 'screen' | 'halftone' | 'cracked' | 'puff' | 'embroidery' | 'chenille'
  | 'applique' | 'patch' | 'woven' | 'emboss' | 'deboss' | 'foil' | 'rhinestone' | 'bleach';
export type Fabric = 'jersey' | 'fleece' | 'rib' | 'twill' | 'mesh' | 'nylon' | 'leather' | 'knit';
export type Wash = 'none' | 'heather' | 'pigment' | 'acid' | 'dip' | 'stripe';
export type Family =
  | 'tee' | 'croptee' | 'longsleeve' | 'tank' | 'polo' | 'jersey' | 'hoodie' | 'ziphoodie' | 'crewneck' | 'jacket'
  | 'varsity' | 'dress' | 'bra' | 'pants' | 'leggings' | 'shorts' | 'skirt' | 'cap' | 'bucket' | 'beanie' | 'tote' | 'bag' | 'socks';

export type TagAt = 'neck' | 'hem' | 'patch' | 'hang';
/** One branded trim: neck label, hem tag, patch or hangtag. Designed once per brand, copied onto garments. */
export interface Tag { at: TagAt; text: string; sub: string; font: string; bg: string; ink: string; artId?: string; w: number; ratio: number; shape: 'rect' | 'round'; how: 'printed' | 'woven' | 'embroidered' | 'card' }
export interface Mark { id: string; name: string; artId: string }
export interface Brand {
  id: string; name: string; tagline: string; story: string; colors: string[]; font: string;
  logoId?: string; tier: 'value' | 'core' | 'premium' | 'luxury'; created: number;
  /** Pantone codes typed in by the owner, by color position. Empty means use the nearest match. */
  pms?: Record<string, string>; marks?: Mark[]; tags?: Partial<Record<TagAt, Tag>>; autoKit?: boolean;
}
export type Lockup = 'arch' | 'badge' | 'college' | 'stack' | 'bar' | 'swoosh';
export interface Layer {
  id: string; kind: 'image' | 'text'; name: string; side: Side; zone: Zone;
  artId?: string; text?: string; font?: string; color?: string; arch?: number;
  look: Look; tech: Tech; inks: number; border: string; removeBg: boolean;
  x: number; y: number; w: number; rot: number; hidden?: boolean;
  tag?: Tag; lockup?: Lockup; /** Worn-in look, 0 to 100. Part of the art, so it prints that way. */ wear?: number;
}
export type Status = 'idea' | 'sample' | 'approved' | 'live';
export type PieceKind = 'left' | 'right' | 'upper' | 'lower' | 'diagonal' | 'center' | 'panels' | 'sleeves' | 'sleeveL' | 'sleeveR' | 'hood' | 'under';
export interface Colors { body: string; sleeve: string; trim: string }
/** Another garment sewn onto the main one. */
export interface Piece { id: string; family: Family; colors: Colors; fabric: Fabric; wash: Wash; kind: PieceKind; pos: number; angle: number }
export type Finish = 'clean' | 'flatlock' | 'overlock' | 'raw' | 'tape';
export type SampleStep = 'ordered' | 'making' | 'shipped' | 'arrived' | 'checked';
/** One test piece: where it was ordered, how far along it is, and the photo laid over the design. */
export interface Sample {
  step?: SampleStep; from?: string; order?: string; link?: string; size?: string; price?: number; ship?: number; total?: number; currency?: string; status?: string;
  photoId?: string; side?: Side; fit?: { x: number; y: number; s: number; r: number }; note?: string;
}
export interface Design {
  id: string; brandId: string; collabId?: string; name: string; family: Family; photoId?: string;
  colors: Colors; fabric: Fabric; wash: Wash; blankId?: number;
  layers: Layer[]; qty: number; retail: number; blankCost?: number; status: Status; thumb?: string; tv?: number; updated: number;
  pieces?: Piece[]; seam?: { finish: Finish; thread: string }; model?: string; extras?: string[]; badge?: string;
  /** Set once the design is in print on demand mode. */
  pod?: { site?: string; link?: string; sent?: string }; dream?: string;
  /** Garment size the inches are measured on. Older designs have none and keep the standard pattern. */
  size?: string; sample?: Sample;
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
