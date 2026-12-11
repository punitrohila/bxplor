export type ParcelType =
  | "plot"
  | "showroom"
  | "food_court"
  | "parking"
  | "office"
  | "anchor_plot";

export type CameraMode = "dollhouse" | "walk" | "drone" | "topdown";

export type TimeOfDayPreset = "morning" | "noon" | "sunset" | "night";

export type ViewPresetId =
  | "overview"
  | "entry"
  | "foodCourts"
  | "driveThrough"
  | "showrooms"
  | "parking"
  | "office"
  | "anchorPlot"
  | "resWest"
  | "resSouth";

export interface Parcel {
  id: string;
  type: ParcelType;
  number: string | null;
  label: string;
  sqYards: number;
  sqFeet: number;
  widthFt: number;
  depthFt: number;
  angleDeg: number;
  centroid: [number, number];
  polygon: [number, number][];
}

export interface MasterplanData {
  meta: {
    project: string;
    title: string;
    location: string;
    planners: string;
    date: string;
    northAngleDeg: number;
    rotationAppliedDeg: number;
    ptToFt: number;
    ptToM: number;
    totalParcels: number;
    counts: Record<string, number>;
  };
  boundsM: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    width: number;
    depth: number;
  };
  blueprintBounds: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  };
  siteBoundary: [number, number][];
  boulevardSpine: [number, number][];
  boulevardX: number;
  highway: {
    center: [number, number];
    angleRad: number;
    widthM: number;
  };
  landmarks: {
    entry: [number, number];
    toll: [number, number];
    signBoard: [number, number];
    driveThrough: [number, number];
    flagPlaza: [number, number];
    foodCourts: [number, number];
    showrooms: [number, number];
    parking: [number, number];
    office: [number, number];
    anchorPlot: [number, number];
    resWest: [number, number];
    resSouth: [number, number];
  };
  trees: [number, number][];
  avenueTrees?: [number, number][];
  chakroads?: [number, number][];
  parcels: Parcel[];
}

export interface CameraTargetRequest {
  position: [number, number, number];
  target: [number, number, number];
  nonce: number;
}
