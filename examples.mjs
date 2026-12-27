// Slide-like teaching cases plus a published interface palette.
const heading = (name = 'Heading', ink = '#FFFFFF', start = 0, end = 1000, target = 4.5) => ({
  name,
  ink,
  start,
  end,
  target,
})
export const examples = {
  sliver: {
    stops: [
      [0, '#152356'],
      [320, '#2344AA'],
      [469, '#005878'],
      [474, '#4ADDC9'],
      [479, '#005878'],
      [690, '#5C3392'],
      [1000, '#A52157'],
    ],
    labels: [heading(), heading('Caption', '#FDEBFF', 650, 960, 7)],
    tolerance: 2,
  },
  spectrum: {
    stops: [
      [0, '#F8654C'],
      [220, '#FFBC46'],
      [470, '#FAEAA6'],
      [780, '#35C9CA'],
      [1000, '#5977EF'],
    ],
    labels: [heading('Title', '#131934', 0, 830), heading('Meta', '#2E2150', 780, 1000)],
    tolerance: 1,
  },
  clash: {
    stops: [
      [0, '#121436'],
      [1000, '#FBF0C9'],
    ],
    labels: [heading('Light'), heading('Dark', '#10132A')],
    tolerance: 1,
  },
  bragg: {
    angle: 130,
    stops: [
      [0, '#171D38'],
      [1000, '#262B5C'],
    ],
    labels: [heading('Panel'), heading('Legend', '#C7CCE9')],
    tolerance: 0,
  },
  tie: {
    stops: [
      [0, '#8B6F7A'],
      [1000, '#8C6E7A'],
    ],
    labels: [heading()],
    tolerance: 0,
  },
  split: {
    stops: [
      [0, '#010203'],
      [1000, '#020301'],
    ],
    labels: [heading('Badge', '#777777', 0, 1000, 3)],
    tolerance: 0,
  },
}
