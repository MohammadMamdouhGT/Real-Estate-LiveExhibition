export const COMPANIES = 'https://gulfterminal.com/APi3DShow/api/Companies/v1/GetCompanies';
export const UNITS = new URL('UnitTypes/', COMPANIES).href;
const APP = new URL('/APi3DShow/', COMPANIES);

// CompanyBoothLayout chooses positions independently in each 19-booth hall.
const priority = [2, 3, 1, 4, 7, 8, 5, 6, 9, 10, 13, 12, 14, 11, 15, 17, 18, 16, 19];
const list = (value) => (Array.isArray(value) ? value : []);
const text = (value) => (typeof value === 'string' ? value.trim() : '');
const integer = (value) => (Number.isSafeInteger(value) ? value : 0);

function asset(value, kind, media) {
  const path = text(value).replaceAll('\\', '/').replace(/^~\//, '');
  if (!path || !URL.canParse(path, APP)) return '';
  const url = new URL(path, APP);
  // Older deployments occasionally return absolute HTTP artwork on the same host.
  if (url.protocol === 'http:' && url.hostname === APP.hostname) url.protocol = 'https:';
  if (url.protocol !== 'https:' || url.username || url.password) return '';
  return media(url.href, kind) || '';
}

function projectFor(project, index, companyId, media) {
  const id = integer(project.id);
  const name = text(project.name);
  const place = text(project.place);
  const photos = new Set();
  function add(value) {
    const photo = asset(value, 'image', media);
    if (photo) photos.add(photo);
  }
  add(project.coverUrl);
  for (const photo of list(project.imageUrls)) add(photo);
  let unitId = 0;
  for (const unit of list(project.unitTypes)) {
    add(unit?.coverUrl);
    if (!unitId && integer(unit?.id) > 0) unitId = unit.id;
  }
  return {
    id,
    key: `${companyId}-${id}-${index}`,
    name,
    ar: text(project.nameAr) || name,
    place,
    placeAr: text(project.placeAr) || place,
    cover: photos.values().next().value || '',
    photos: [...photos],
    video: asset(project.videoUrl, 'video', media),
    unitId: id > 0 && photos.size < 3 ? unitId : 0,
  };
}

function companyFor(company, media) {
  const content = company.boothContent;
  const name = text(company.name);
  const description = text(company.description);
  const video = asset(text(content?.kioskVideoUrl) || company.kioskVideoUrl, 'video', media);
  const projects = list(company.projects ?? content?.projects)
    .filter((project) => text(project?.name))
    .map((project, index) => projectFor(project, index, company.id, media));
  return {
    id: company.id,
    name,
    ar: text(company.nameAr) || name,
    logo: asset(company.coverUrl, 'image', media),
    description,
    descriptionAr: text(company.descriptionAr) || description,
    projectCount: integer(company.projectCount),
    userCount: integer(company.userCount),
    yearsOfExperience: integer(company.yearsOfExperience),
    offersCount: Math.max(0, integer(company.offersCount)),
    maxDiscountPercent: Number.isFinite(company.maxDiscountPercent) ? company.maxDiscountPercent : 0,
    details: list(content?.details)
      .filter(Boolean)
      .map((detail) => ({ key: text(detail.key), value: text(detail.value) })),
    projects,
    kiosk: video
      ? { video, cover: asset(content?.kioskPosterUrl, 'image', media), fallback: false }
      : { video: 'projects/exhibition-intro.mp4', cover: 'projects/exhibition-intro.jpg', fallback: true },
  };
}

export function normalize(payload, media) {
  const companies = payload?.data?.companies;
  if (payload?.isSuccess !== true || !Array.isArray(companies)) {
    throw new Error('Missing or unsuccessful company catalogue.');
  }
  // Validate the entire response before replacing any media or booth assignments.
  const ids = new Set();
  for (const company of companies) {
    if (integer(company?.id) <= 0 || !text(company.name)) throw new Error('Invalid company identity.');
    if (ids.has(company.id)) throw new Error('Duplicate company identity.');
    ids.add(company.id);
  }
  const slots = Array(2 * priority.length).fill(null);
  for (let offset = 0; offset < slots.length; offset += priority.length) {
    const hall = companies.slice(offset, offset + priority.length);
    const positions = priority.slice(0, hall.length).sort((a, b) => a - b);
    hall.forEach((company, index) => {
      slots[offset + positions[index] - 1] = companyFor(company, media);
    });
  }
  return { total: companies.length, slots };
}

export function extraPhoto(payload, project, media) {
  const unit = payload?.data;
  if (
    payload?.isSuccess !== true ||
    integer(project?.unitId) <= 0 ||
    integer(project.id) <= 0 ||
    unit?.id !== project.unitId ||
    unit.projectId !== project.id
  )
    return '';
  // Prefer the newest non-cover image. A newer attachment may repeat an existing photo.
  const candidates = list(unit.attachments)
    .filter(
      (file) =>
        file &&
        !file.isCover &&
        text(file.kind).toLowerCase() === 'image' &&
        Number.isSafeInteger(file.id) &&
        file.id >= 0,
    )
    .sort((a, b) => b.id - a.id);
  for (const file of candidates) {
    const photo = asset(file.url, 'image', media);
    if (photo && !project.photos.includes(photo)) return photo;
  }
  return '';
}
