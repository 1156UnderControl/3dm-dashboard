import { compressImage } from '../ui/common/ImageField'

export interface FieldImage { imagem: string; img_w: number; img_h: number; orig_w: number; orig_h: number }

/** Size of an image URL once loaded. */
function sizeOf(src: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight })
    img.onerror = () => reject(new Error('Não foi possível ler a imagem.'))
    img.src = src
  })
}

/**
 * The field image as stored: at most 2400 px wide and 650 kB of image (about 870 kB as a data URL; the item must
 * stay under Firestore's 1 MiB), with its size and the original size (numeric calibration uses the original
 * pixels per meter).
 */
export async function loadFieldImage(file: File): Promise<FieldImage> {
  const url = URL.createObjectURL(file)
  try {
    const orig = await sizeOf(url)
    const imagem = await compressImage(file, 650_000, undefined, 2400)
    const out = await sizeOf(imagem)
    return { imagem, img_w: out.w, img_h: out.h, orig_w: orig.w, orig_h: orig.h }
  } finally {
    URL.revokeObjectURL(url)
  }
}
