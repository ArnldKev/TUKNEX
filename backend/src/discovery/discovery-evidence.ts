import {BadRequestException} from '@nestjs/common';
import {createHash} from 'node:crypto';
import path from 'node:path';
export const DISCOVERY_EVIDENCE_MAX_BYTES=2*1024*1024;
export const DISCOVERY_EVIDENCE_MAX_FILES=10;
const formats:Record<string,{extensions:string[];extension:string}>={
 'application/pdf':{extensions:['.pdf'],extension:'.pdf'},
 'image/png':{extensions:['.png'],extension:'.png'},
 'image/jpeg':{extensions:['.jpg','.jpeg'],extension:'.jpg'},
};
export function validateDiscoveryEvidence(file?:Express.Multer.File){
 if(!file?.buffer?.length||file.size!==file.buffer.length||file.size>DISCOVERY_EVIDENCE_MAX_BYTES)throw new BadRequestException('Selecciona un archivo PDF, PNG o JPG de hasta 2 MB.');
 const format=formats[file.mimetype];if(!format)throw new BadRequestException('Solo se permiten PDF, PNG y JPG.');
 const original=path.win32.basename(path.posix.basename(file.originalname||'archivo'));
 if(!format.extensions.includes(path.extname(original).toLowerCase()))throw new BadRequestException('La extensión no coincide con el tipo del archivo.');
 const bytes=file.buffer;
 const valid=file.mimetype==='application/pdf'
  ?/^%PDF-(1\.[0-7]|2\.0)[\r\n\s]/.test(bytes.subarray(0,12).toString('ascii'))&&bytes.subarray(Math.max(0,bytes.length-1024)).toString('latin1').includes('%%EOF')
  :file.mimetype==='image/png'
   ?bytes.length>=45&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.readUInt32BE(8)===13&&bytes.toString('ascii',12,16)==='IHDR'&&bytes.readUInt32BE(16)>0&&bytes.readUInt32BE(20)>0&&bytes.readUInt32BE(16)*bytes.readUInt32BE(20)<=40000000&&bytes.subarray(-8,-4).toString('ascii')==='IEND'
   :bytes.length>=4&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff&&bytes[bytes.length-2]===0xff&&bytes[bytes.length-1]===0xd9;
 if(!valid)throw new BadRequestException('El contenido no coincide con un PDF, PNG o JPG válido.');
 const stem=path.basename(original,path.extname(original)).normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^A-Za-z0-9 _.-]/g,'_').replace(/^\.+/,'').trim().slice(0,100)||'evidencia';
 return {name:stem+format.extension,mime:file.mimetype,size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
}
export function exposeDiscoveryEvidence(row:Record<string,any>){return {id:row.id,questionId:row.question_id,name:row.filename,mime:row.mime,size:row.byte_size,sha256:row.sha256,sourceRevision:row.source_revision,createdAt:new Date(row.created_at).toISOString(),status:'stored' as const};}
