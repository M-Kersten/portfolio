// The gift shop's address (SHOP_URL, lib/ar.ts) as a QR code, for a phone to
// scan off a computer's screen: rows of modules, drawn as strokes one module
// thick. It only changes if the address does. It was made with Python's segno
// (version 3, error correction M):
//
//   segno.make('https://portfolio.merijnkersten.nl/ar', error='m', micro=False, boost_error=False).matrix

/** Modules along each side. */
export const CODE_SIZE = 29;
export const CODE_PATH =
  'M0 0.5h7m2 0h2m1 0h1m2 0h1m1 0h3m2 0h7M0 1.5h1m5 0h1m4 0h1m1 0h1m1 0h1m4 0h1m1 0h1m5 0h1M0 2.5h1m1 0h3m1 0h1m5 0h1m3 0h3m3 0h1m1 0h3m1 0h1M0 3.5h1m1 0h3m1 0h1m2 0h2m1 0h2m1 0h1m2 0h1m3 0h1m1 0h3m1 0h1M0 4.5h1m1 0h3m1 0h1m2 0h3m1 0h6m3 0h1m1 0h3m1 0h1M0 5.5h1m5 0h1m1 0h2m2 0h9m1 0h1m5 0h1M0 6.5h7m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h7M9 7.5h1m2 0h1m4 0h1m1 0h1M0 8.5h1m2 0h1m1 0h2m1 0h1m1 0h2m3 0h2m3 0h2m1 0h1M0 9.5h1m1 0h1m1 0h1m2 0h1m2 0h1m1 0h1m7 0h3m2 0h1m2 0h1M1 10.5h3m2 0h5m1 0h1m4 0h3m1 0h1m2 0h4M1 11.5h2m1 0h1m2 0h1m2 0h1m3 0h3m1 0h2m1 0h3m2 0h2M1 12.5h2m1 0h1m1 0h2m1 0h1m1 0h2m2 0h3m2 0h4m1 0h1m1 0h2M0 13.5h3m1 0h1m2 0h2m1 0h3m4 0h1m1 0h3M0 14.5h1m3 0h1m1 0h2m2 0h2m4 0h2m2 0h2m1 0h1m1 0h4M1 15.5h1m2 0h2m1 0h2m2 0h4m1 0h5m1 0h2m1 0h1m1 0h1M1 16.5h3m2 0h1m2 0h3m1 0h3m1 0h1m2 0h2m1 0h1m3 0h1M2 17.5h4m1 0h1m1 0h1m6 0h1m1 0h1m2 0h3m1 0h1m2 0h1M0 18.5h1m5 0h2m3 0h1m1 0h1m2 0h3m1 0h2m1 0h1m3 0h2M3 19.5h2m3 0h1m4 0h1m3 0h1m1 0h4m1 0h1m2 0h2M0 20.5h1m1 0h1m3 0h1m2 0h4m1 0h3m2 0h6m1 0h1M8 21.5h1m4 0h1m3 0h4m3 0h1m1 0h3M0 22.5h7m4 0h4m2 0h2m1 0h1m1 0h1m1 0h1m2 0h1M0 23.5h1m5 0h1m1 0h6m2 0h1m1 0h3m3 0h3M0 24.5h1m1 0h3m1 0h1m3 0h1m3 0h4m2 0h5m2 0h2M0 25.5h1m1 0h3m1 0h1m1 0h1m1 0h1m2 0h2m2 0h4m1 0h6M0 26.5h1m1 0h3m1 0h1m2 0h2m1 0h3m2 0h1m1 0h2m3 0h3m1 0h1M0 27.5h1m5 0h1m5 0h2m1 0h3m1 0h5m3 0h1M0 28.5h7m1 0h2m1 0h3m3 0h1m2 0h2m2 0h1m2 0h1';
