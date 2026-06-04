import { AppError } from '../errors/app-error.js';

interface MultipartPart {
  name?: string;
  filename?: string;
  contentType?: string;
  data: Buffer;
}

export function parseMultipart(body: Buffer, contentType: string): Record<string, any> {
  const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
  if (!boundaryMatch) {
    throw new AppError('BAD_REQUEST', 400, 'Multipart boundary not found');
  }
  const boundary = boundaryMatch[1] || boundaryMatch[2];
  if (!boundary) {
    throw new AppError('BAD_REQUEST', 400, 'Multipart boundary empty');
  }
  const boundaryBuffer = Buffer.from(`--${boundary}`);
  
  const parts: MultipartPart[] = [];
  let index = body.indexOf(boundaryBuffer);
  
  while (index !== -1) {
    const nextIndex = body.indexOf(boundaryBuffer, index + boundaryBuffer.length);
    if (nextIndex === -1) break;
    
    let partStart = index + boundaryBuffer.length;
    if (body[partStart] === 13 && body[partStart + 1] === 10) { // \r\n
      partStart += 2;
    } else if (body[partStart] === 10) { // \n
      partStart += 1;
    }
    
    let partEnd = nextIndex;
    if (body[partEnd - 2] === 13 && body[partEnd - 1] === 10) { // \r\n
      partEnd -= 2;
    } else if (body[partEnd - 1] === 10) { // \n
      partEnd -= 1;
    }
    
    const partBuffer = body.subarray(partStart, partEnd);
    
    let headerEnd = partBuffer.indexOf('\r\n\r\n');
    let headerLength = 4;
    if (headerEnd === -1) {
      headerEnd = partBuffer.indexOf('\n\n');
      headerLength = 2;
    }
    
    if (headerEnd !== -1) {
      const headersString = partBuffer.subarray(0, headerEnd).toString('utf-8');
      const data = partBuffer.subarray(headerEnd + headerLength);
      
      const part: MultipartPart = { data };
      
      const lines = headersString.split(/\r?\n/);
      for (const line of lines) {
        const colonIdx = line.indexOf(':');
        if (colonIdx === -1) continue;
        const key = line.substring(0, colonIdx).trim().toLowerCase();
        const val = line.substring(colonIdx + 1).trim();
        
        if (key === 'content-disposition') {
          const nameMatch = val.match(/name="([^"]+)"/);
          const name = nameMatch?.[1];
          if (name !== undefined) part.name = name;
          const filenameMatch = val.match(/filename="([^"]+)"/);
          const filename = filenameMatch?.[1];
          if (filename !== undefined) part.filename = filename;
        } else if (key === 'content-type') {
          part.contentType = val;
        }
      }
      
      parts.push(part);
    }
    
    index = nextIndex;
  }
  
  const result: Record<string, any> = {};
  for (const part of parts) {
    if (!part.name) continue;
    if (part.filename) {
      result[part.name] = {
        filename: part.filename,
        mimetype: part.contentType,
        data: part.data
      };
    } else {
      result[part.name] = part.data.toString('utf-8');
    }
  }
  
  return result;
}
