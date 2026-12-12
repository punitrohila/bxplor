export type BlockId = "A" | "B" | "C" | "D" | "E";

export type UnitKind = "anchor" | "sco";

export type CoreKind = "corridor" | "apex_upper" | "toilet" | "lift" | "ancillary" | "utility";

export type TimeOfDayPreset = "golden" | "daylight" | "twilight" | "night";

export type CameraMode = "cinematic" | "orbit" | "walk" | "topdown" | "tour";

export interface RealEstateListing {
  id: string;
  address: string;
  matchedUnitId: string | null;
  priceCr: number;
  priceLabel: string;
  beds: string;
  note: string;
  booked?: boolean;
}

export type ZonePresetId =
  | "overview"
  | "entry"
  | "nikBakers"
  | "blockA"
  | "apexFoyer"
  | "blockB"
  | "b11Anchor"
  | "centralSouth"
  | "centralIsland"
  | "bikanerInterior"
  | "centralLift"
  | "eastGarden";

export interface FacadeEdgeInfo {
  mid: [number, number];
  normal?: [number, number];
  length: number;
  rotY: number;
}

export type InteriorViewMode = "exterior" | "interior" | "cutaway";

export type BuildPhase = "idle" | "roads" | "buildings" | "complete";

export interface BuildAnimClock {
  active: boolean;
  playing: boolean;
  completed: boolean;
  elapsedSec: number;
  totalDurationSec: number;
}

export interface DoorPortalSpec {
  mid: [number, number];
  rotY: number;
  widthM: number;
  heightM: number;
}

export interface StructuralColumn {
  id: string;
  label: string;
  block: BlockId;
  unitId: string;
  pos: [number, number];
  size: [number, number];
  angleRad: number;
  heightM: number;
}

export interface StaircaseSpec {
  id: string;
  unitId: string;
  block: BlockId;
  start: [number, number];
  end: [number, number];
  widthM: number;
  riseM: number;
  steps: number;
}

export interface ElevatorSpec {
  id: string;
  label: string;
  block: BlockId;
  unitId: string;
  center: [number, number];
  widthM: number;
  depthM: number;
  angleRad: number;
  maxTravelM: number;
}

export interface RestroomSpec {
  id: string;
  label: string;
  unitId: string;
  center: [number, number];
  widthM: number;
  depthM: number;
  angleRad: number;
  cubicles: number;
}

export interface FirstFloorSlabSpec {
  unitId: string;
  block: BlockId;
  elevationM: number;
  secondElevationM?: number | null;
  outer: [number, number][];
  holes: [number, number][][];
}

export interface CommercialUnit {
  id: string;
  label: string;
  block: BlockId;
  kind: UnitKind;
  tenant: string | null;
  subtitle: string;
  dims: string;
  widthFt: number;
  depthFt: number;
  sqft: number;
  combinedSqft?: number | null;
  floors: string;
  heightM: number;
  isAnchor: boolean;
  facingAngleRad: number;
  centroid: [number, number];
  polygon: [number, number][];
  upperPolygon?: [number, number][] | null;
  facadeEdge?: FacadeEdgeInfo;
  westEdge?: FacadeEdgeInfo;
  eastEdge?: FacadeEdgeInfo;
  diagEdge?: FacadeEdgeInfo;
  neEdge?: FacadeEdgeInfo;
  doorPortals?: DoorPortalSpec[];
}

export interface CoreBlock {
  id: string;
  label: string;
  kind: CoreKind;
  heightM: number;
  centroid: [number, number];
  polygon: [number, number][];
}

export interface ParkedCarSlot {
  pos: [number, number];
  yawRad: number;
}

export interface MasterplanData {
  meta: {
    name: string;
    subtitle: string;
    architect: string;
    revisionDate: string;
    scalePtPerFt: number;
    metersPerPt: number;
    totalUnits: number;
    totalParkedCars: number;
    dimensions: {
      southFrontageFt: string;
      nwWingFt: string;
      neWingFt: string;
      sideRoadFt: string;
      corridorWidthFt: string;
      drivewayWidthFt: string;
    };
    counts: Record<BlockId, number>;
  };
  blueprint: {
    image: string;
    widthM: number;
    heightM: number;
    center: [number, number];
    bounds: {
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
    };
  };
  siteBoundary: [number, number][];
  nh344Polyline: [number, number][];
  sideRoad50ft: {
    start: [number, number];
    end: [number, number];
    widthM: number;
    angleRad: number;
  };
  gates: {
    in: [number, number];
    out: [number, number];
  };
  colonnades: {
    blockA: [number, number][];
    blockB: [number, number][];
    blockAAngleRad: number;
    blockBAngleRad: number;
  };
  units: CommercialUnit[];
  coreBlocks: CoreBlock[];
  vWingRoofPolygon: [number, number][];
  centralIslandRoofPolygon: [number, number][];
  b11RoofRings: [number, number][][];
  signageAnchors: {
    c1South: FacadeEdgeInfo;
    c1West: FacadeEdgeInfo;
    c2to5South: FacadeEdgeInfo;
    d1to3South: FacadeEdgeInfo;
    d3East: FacadeEdgeInfo;
    a1Front: FacadeEdgeInfo;
    b11Front: FacadeEdgeInfo;
  };
  planters: [number, number][][];
  parkedCars: ParkedCarSlot[];
  circulationLoop: [number, number][];
  landmarks: {
    center: [number, number];
    pylon: [number, number];
    nikBakers: [number, number];
    blockA: [number, number];
    apexFoyer: [number, number];
    blockB: [number, number];
    b11Anchor: [number, number];
    centralIsland: [number, number];
    centralSouth: [number, number];
    eastGarden: [number, number];
    stpUtility: [number, number];
    inGate: [number, number];
    outGate: [number, number];
  };
  structuralColumns?: StructuralColumn[];
  staircases?: StaircaseSpec[];
  elevators?: ElevatorSpec[];
  restrooms?: RestroomSpec[];
  firstFloorSlabs?: FirstFloorSlabSpec[];
}

export interface CameraTargetRequest {
  position: [number, number, number];
  target: [number, number, number];
  nonce: number;
}

export interface CameraTelemetry {
  x: number;
  y: number;
  z: number;
  yawRad: number;
}

export interface CinematicChapter {
  id: number;
  title: string;
  subtitle: string;
  durationSec: number;
}
