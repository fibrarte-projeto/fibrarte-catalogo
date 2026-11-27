import { MAX_SOURCE_PHOTO_BYTES, MAX_PHOTO_DATA_LENGTH, validatePhotoData } from './productValidation';
export async function validatePhotoFile(file: File): Promise<void> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Use uma fotografia JPEG, PNG ou WebP. Outros formatos precisam ser convertidos.');
  if (!file.size || file.size > MAX_SOURCE_PHOTO_BYTES) throw new Error('Escolha uma fotografia de até 10 MiB.');
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const matches = file.type === 'image/jpeg' ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    : file.type === 'image/png' ? [137,80,78,71,13,10,26,10].every((v,i) => bytes[i] === v)
    : String.fromCharCode(...bytes.slice(0,4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8,12)) === 'WEBP';
  if (!matches) throw new Error('O arquivo não corresponde ao formato de imagem informado.');
}
export async function processPhoto(file: File): Promise<string> {
  await validatePhotoFile(file);
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    const cleanup = () => { clearTimeout(timer); URL.revokeObjectURL(url); img.onload = null; img.onerror = null; };
    const timer = setTimeout(() => { cleanup(); img.src = ''; reject(new Error('A leitura da foto demorou demais. Escolha outra imagem.')); }, 15000);
    img.onload = () => { cleanup(); resolve(img); };
    img.onerror = () => { cleanup(); reject(new Error('Não foi possível abrir a fotografia. Escolha outro arquivo.')); };
    img.src = url;
  });
  if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 20000000)
    throw new Error('A imagem deve ter no máximo 20 megapixels. Reduza a resolução antes de enviar.');
  const canvas = document.createElement('canvas'), context = canvas.getContext('2d');
  if (!context) throw new Error('Este navegador não conseguiu processar a fotografia.');
  for (const maxSide of [900,720,576]) {
    const ratio = Math.min(1, maxSide / Math.max(image.naturalWidth,image.naturalHeight));
    canvas.width = Math.max(1,Math.round(image.naturalWidth * ratio));
    canvas.height = Math.max(1,Math.round(image.naturalHeight * ratio));
    context.fillStyle = '#ffffff'; context.fillRect(0,0,canvas.width,canvas.height);
    context.drawImage(image,0,0,canvas.width,canvas.height);
    for (const quality of [.82,.7,.58,.46,.34]) {
      const data = canvas.toDataURL('image/jpeg',quality);
      if (data.length <= MAX_PHOTO_DATA_LENGTH) { validatePhotoData(data); return data; }
    }
  }
  throw new Error('Não foi possível reduzir esta fotografia ao limite seguro. Escolha uma imagem menor.');
}
