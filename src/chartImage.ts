export interface QuantizedGrid {
  cells: (string | null)[]
  palette: string[]
}

interface ColorSample {
  red: number
  green: number
  blue: number
  count: number
}

function colorHex(red: number, green: number, blue: number) {
  return '#' + [red, green, blue].map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')
}

function splitColorBox(samples: ColorSample[]) {
  const ranges = [
    Math.max(...samples.map((sample) => sample.red)) - Math.min(...samples.map((sample) => sample.red)),
    Math.max(...samples.map((sample) => sample.green)) - Math.min(...samples.map((sample) => sample.green)),
    Math.max(...samples.map((sample) => sample.blue)) - Math.min(...samples.map((sample) => sample.blue)),
  ]
  const channel = ranges.indexOf(Math.max(...ranges))
  const channelName = (['red', 'green', 'blue'] as const)[channel]
  const ordered = [...samples].sort((left, right) => left[channelName] - right[channelName])
  const halfway = ordered.reduce((sum, sample) => sum + sample.count, 0) / 2
  let total = 0
  const splitAt = ordered.findIndex((sample) => {
    total += sample.count
    return total >= halfway
  })
  return [ordered.slice(0, splitAt + 1), ordered.slice(splitAt + 1)]
}

export function quantizePixels(pixels: Uint8ClampedArray, maxColors: number): QuantizedGrid {
  const histogram = new Map<number, ColorSample>()
  const source: (ColorSample | null)[] = []
  for (let index = 0; index < pixels.length; index += 4) {
    if (pixels[index + 3] < 8) {
      source.push(null)
      continue
    }
    const red = pixels[index]
    const green = pixels[index + 1]
    const blue = pixels[index + 2]
    const key = red << 16 | green << 8 | blue
    const sample = histogram.get(key)
    if (sample) sample.count++
    else histogram.set(key, { red, green, blue, count: 1 })
    source.push(histogram.get(key)!)
  }

  let boxes = histogram.size ? [[...histogram.values()]] : []
  while (boxes.length < Math.min(32, Math.max(1, Math.floor(maxColors)))) {
    const splittable = boxes.map((box, index) => ({ box, index })).filter(({ box }) => box.length > 1)
    if (!splittable.length) break
    const { box: selected, index } = splittable.reduce<{ box: ColorSample[]; index: number; score: number }>((best, item) => {
      const range = (values: ColorSample[], channel: 'red' | 'green' | 'blue') =>
        Math.max(...values.map((sample) => sample[channel])) - Math.min(...values.map((sample) => sample[channel]))
      const score = Math.max(range(item.box, 'red'), range(item.box, 'green'), range(item.box, 'blue'))
      return score > best.score ? { ...item, score } : best
    }, { ...splittable[0], score: -1 })
    const [left, right] = splitColorBox(selected)
    if (!left.length || !right.length) break
    boxes.splice(index, 1, left, right)
  }

  const palette = boxes.map((box) => {
    const weight = box.reduce((sum, sample) => sum + sample.count, 0)
    return colorHex(
      box.reduce((sum, sample) => sum + sample.red * sample.count, 0) / weight,
      box.reduce((sum, sample) => sum + sample.green * sample.count, 0) / weight,
      box.reduce((sum, sample) => sum + sample.blue * sample.count, 0) / weight,
    )
  })
  const colors = palette.map((color) => [1, 3, 5].map((offset) => Number.parseInt(color.slice(offset, offset + 2), 16)))
  const cells = source.map((sample) => {
    if (!sample) return null
    let closest = 0
    let distance = Infinity
    colors.forEach(([red, green, blue], index) => {
      const candidate = (sample.red - red) ** 2 + (sample.green - green) ** 2 + (sample.blue - blue) ** 2
      if (candidate < distance) { closest = index; distance = candidate }
    })
    return palette[closest]
  })
  return { cells, palette }
}

export async function imageFileToGrid(file: File, width: number, height: number, maxColors: number): Promise<QuantizedGrid> {
  if (!file.type.startsWith('image/') || file.size === 0 || file.size > 20 * 1024 * 1024) throw new Error('지원하지 않거나 크기가 너무 큰 이미지입니다.')
  const bitmap = await createImageBitmap(file)
  try {
    if (bitmap.width * bitmap.height > 40_000_000) throw new Error('이미지 해상도가 너무 큽니다.')
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const scale = Math.min(width / bitmap.width, height / bitmap.height)
    const drawWidth = bitmap.width * scale
    const drawHeight = bitmap.height * scale
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('이미지를 읽을 수 없습니다.')
    context.clearRect(0, 0, width, height)
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    context.drawImage(bitmap, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight)
    return quantizePixels(context.getImageData(0, 0, width, height).data, maxColors)
  } finally {
    bitmap.close()
  }
}
