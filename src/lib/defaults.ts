import {
  DEFAULT_LINE_ID_COLUMNS,
  type DueDateConfig,
  type HighValueConfig,
  type LineIdConfig,
} from '../types/logistics';

export const DEFAULT_DRIVE_FOLDER_ID = '1vpo9b2PTC_4Vypec64tM2LchYJpSoTmI';

export const DEFAULT_LINE_ID_CONFIG: LineIdConfig = {
  columns: [...DEFAULT_LINE_ID_COLUMNS],
  emptyMarker: 'VACIO',
  separator: '|',
  uppercase: true,
  stripLeadingZeros: false,
};

export const DEFAULT_HIGH_VALUE_CONFIG: HighValueConfig = {
  amountColumn: 'importeOT',
  thresholdMode: 'percentile',
  fixedThreshold: 50000,
  percentileThreshold: 75,
  maxHoursSinceOT: 4,
  referenceClock: 'snapshot',
  requireNotFinalizedBulto: true,
  requireZeroPickingOrOpenOT: true,
  includeOTWithError: true,
};

export const DEFAULT_DUE_DATE_CONFIG: DueDateConfig = {
  triggerStatuses: ['OT NO TRABAJADAS', 'PARA EMITIR OT'],
  statusSource: 'auto',
  baseDateColumn: 'fechaReparto',
  floorMode: 'today',
  businessDaysOnly: false,
  defaultOffsetDays: 0,
  soonThresholdDays: 1,
  classOffsets: [
    { id: 'cls-ymp1', claseOrdVtas: 'YMP1', offsetDays: 0, notes: 'Despacho en el día (0d)' },
    { id: 'cls-yep1', claseOrdVtas: 'YEP1', offsetDays: 0, notes: 'Despacho en el día (0d)' },
    { id: 'cls-ygp1', claseOrdVtas: 'YGP1', offsetDays: 0, notes: 'Despacho en el día (0d)' },
    { id: 'cls-yme1', claseOrdVtas: 'YME1', offsetDays: 0, notes: 'Despacho en el día (0d)' },
    { id: 'cls-ymp2', claseOrdVtas: 'YMP2', offsetDays: 1, notes: 'Ventana +1 día' },
    { id: 'cls-yep2', claseOrdVtas: 'YEP2', offsetDays: 1, notes: 'Ventana +1 día' },
    { id: 'cls-ygp2', claseOrdVtas: 'YGP2', offsetDays: 1, notes: 'Ventana +1 día' },
    { id: 'cls-ymp4', claseOrdVtas: 'YMP4', offsetDays: 2, notes: 'Ventana +2 días' },
    { id: 'cls-yep4', claseOrdVtas: 'YEP4', offsetDays: 2, notes: 'Ventana +2 días' },
    { id: 'cls-ygp4', claseOrdVtas: 'YGP4', offsetDays: 2, notes: 'Ventana +2 días' },
    { id: 'cls-yml2', claseOrdVtas: 'YML2', offsetDays: 3, notes: 'Ventana +3 días' },
    { id: 'cls-yml4', claseOrdVtas: 'YML4', offsetDays: 3, notes: 'Ventana +3 días' },
  ],
};
