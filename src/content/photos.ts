/**
 * Editorial photography for the home page. Empty by default: the site is
 * designed to stand on its drawings alone.
 *
 * To add photos: put licensed images in /public/photos (WebP or JPEG, at least
 * 2400 px on the long side), then list them here. The first photo is shown
 * wide, the next two as a pair. Interiors only: natural materials, daylight,
 * no people in hard hats. Write the alt text as what is actually in the picture.
 */
export interface EditorialPhoto {
  /** Path under /public, e.g. "/photos/kitchen-oak.webp". */
  src: string;
  width: number;
  height: number;
  alt: string;
  /** Short caption shown under the photo. */
  caption?: string;
  /** CSS object-position for the crop, e.g. "50% 60%". */
  focus?: string;
}

export const PHOTOS: EditorialPhoto[] = [];
