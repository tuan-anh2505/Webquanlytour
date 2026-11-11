const fs = require('node:fs/promises');
const path = require('node:path');
const destination = path.resolve(__dirname, '../../frontend/public/images/domestic');
const selections = [
  ['ha-long', 'File:20190926 Ha Long Bay-1.jpg'],
  ['hoi-an', 'File:Lanterns in Hoi An 2.jpg'],
  ['ninh-binh', 'File:Trang An Landscape Complex, Ninh Binh Province, Vietnam, 20240202 1433 5283.jpg'],
  ['sa-pa', 'File:Rice terraces in Sapa, Vietnam.jpg'],
  ['phu-quoc', 'File:Phu Quoc Beach.jpg'],
  ['da-lat', 'File:Dalat railway station (28706757664).jpg'],
  ['ha-long-2', 'File:Hạ Long Bay Panorama, Vietnam.jpg'],
  ['hoi-an-2', 'File:Hội An, Ancient Town, 2020-01 CN-01.jpg'],
  ['ninh-binh-2', 'File:Tam Coc from above.jpg'],
  ['sa-pa-2', 'File:Terraced fields Sa Pa 6.jpg'],
  ['phu-quoc-2', 'File:1 Phu Quoc beach Saigon Phu Quoc Resort and Spa.jpg'],
  ['da-lat-2', 'File:Da Lat - Xuan Huong Lake.jpg']
];
/** Tải ảnh Commons và giấy phép kèm theo; chỉ chạy khi chủ động nhập bộ ảnh mẫu. */
async function main() {
  await fs.mkdir(destination, { recursive: true });
  const credits = [];
  for (const [key, title] of selections) {
    const api = new URL('https://commons.wikimedia.org/w/api.php');
    api.search = new URLSearchParams({ action: 'query', format: 'json', titles: title, prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '1280' });
    const response = await fetch(api, { headers: { 'User-Agent': 'WebquanlytourEducationalDemo/1.0' }, signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`Commons HTTP ${response.status}`);
    const json = await response.json(), info = Object.values(json.query.pages)[0].imageinfo?.[0];
    if (!info) throw new Error(`Không tìm thấy ${title}`);
    const metadata = info.extmetadata, license = metadata.LicenseShortName?.value || '';
    if (!/^(CC BY(?:-SA)? [\d.]+|CC0|Public domain)$/i.test(license)) throw new Error(`Cần kiểm tra giấy phép: ${title} (${license})`);
    const url = new URL(info.thumburl || info.url); url.search = '';
    const image = await fetch(url, { headers: { 'User-Agent': 'WebquanlytourEducationalDemo/1.0' }, signal: AbortSignal.timeout(45000) });
    if (!image.ok || !image.headers.get('content-type')?.startsWith('image/')) throw new Error(`Không tải được ${title}: HTTP ${image.status}`);
    const bytes = Buffer.from(await image.arrayBuffer());
    await fs.writeFile(path.join(destination, `${key}.jpg`), bytes);
    const credit = { key, title, image: `/images/domestic/${key}.jpg`, source: info.descriptionurl, download: url.href, author: (metadata.Artist?.value || '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&'), license, licenseUrl: metadata.LicenseUrl?.value || 'https://creativecommons.org/publicdomain/mark/1.0/', changes: 'Bản thu nhỏ từ Commons; giao diện cắt khung bằng CSS, không thay đổi file ảnh.' };
    credits.push(credit); console.log(JSON.stringify({ key, license, author: credit.author, bytes: bytes.length }));
  }
  await fs.writeFile(path.resolve(destination, '../../image-credits.json'), JSON.stringify(credits, null, 2) + '\n');
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
