-- Tools tab (Jim, 2026-12-02): "+ Add certification" takes PDFs and office
-- files as well as photos. Widens what the private tool-photos bucket accepts;
-- still 30 MB a file, still insert + select only (nothing deleted/overwritten).
UPDATE storage.buckets SET allowed_mime_types = ARRAY[
  'image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp',
  'application/pdf',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv', 'text/plain'
] WHERE id = 'tool-photos';
