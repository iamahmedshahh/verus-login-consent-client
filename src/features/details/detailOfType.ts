import {OrdinalVDXFObject} from 'verus-typescript-primitives';

type DetailClass<T extends OrdinalVDXFObject> = abstract new (...args: never[]) => T;

export function detailOfType<T extends OrdinalVDXFObject>(
  ordinal: OrdinalVDXFObject | undefined,
  type: DetailClass<T>
): T {
  if (!(ordinal instanceof type)) {
    throw new Error('The request detail has an unexpected type.');
  }

  return ordinal;
}
