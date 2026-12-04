import {quickReferenceErrorPayload} from './quick-estimate';
import {DISCOVERY_EVIDENCE_MAX_BYTES} from './discovery-evidence';
import {Body,Controller,Get,Post,Patch,Param,Query,Req,Res,Inject,Module,UseGuards,UseInterceptors,UploadedFile,HttpException,ForbiddenException} from '@nestjs/common';
import {FileInterceptor} from '@nestjs/platform-express';
import type {Request,Response} from 'express';
import {z} from 'zod';
import {SessionGuard,TeamGuard,AdminGuard,type Account} from '../auth/auth';
import {AuthModule} from '../auth/auth.module';
import {DatabaseModule} from '../database/database.module';
import {BillingModule} from '../billing/billing.module';
import {DocumentsModule} from '../documents/documents.module';
import {QuoteAudioModule,QuoteAudioService,audioConfig} from '../ai/quote-audio';
import {AUDIO_MAX_BYTES} from '../domain/quote/audio';
import {DICTATION_POLICY_VERSION} from '../domain/quote/dictation';
import {transcribeAudio,validateAudioFile} from '../ai/groq-audio';
import {AiProviderError} from '../ai/provider-errors';
import {parse} from '../billing/dto';
import {DiscoveryService} from './discovery.service';
type R=Request&{account:Account};
@Controller('api/discovery')
class PublicDiscoveryController{
 constructor(@Inject(DiscoveryService)private s:DiscoveryService,@Inject(QuoteAudioService)private audio:QuoteAudioService){}
 @Get('templates')templates(){return this.s.templates();}
 @Post('dictate') @UseInterceptors(FileInterceptor('file',{limits:{fileSize:AUDIO_MAX_BYTES,files:1,fields:5,parts:6,fieldSize:120}}))
 async dictate(@Req()r:Request,@Body()body:unknown,@UploadedFile()file:Express.Multer.File|undefined,@Res({passthrough:true})res:Response){
  try{
   const origins=(process.env.CORS_ORIGINS||'http://127.0.0.1:3000,http://localhost:3000').split(',').map(value=>value.trim());
   if(!r.headers.origin||!origins.includes(r.headers.origin))throw new ForbiddenException('Origen no autorizado.');
   const input=parse(z.object({templateId:z.string().regex(/^[a-z][a-z0-9_.-]{0,99}$/),templateVersion:z.coerce.number().int().positive(),questionId:z.string().max(100),consent:z.literal('true'),policyVersion:z.literal(DICTATION_POLICY_VERSION)}).strict(),body);
   await this.s.publicDictationQuestion(input.templateId,input.templateVersion,input.questionId);
   if(!audioConfig().enabled)throw new HttpException('El dictado no está disponible. Puedes escribir tu respuesta.',503);
   validateAudioFile(file);return await this.audio.run(r,res,'dictate',signal=>transcribeAudio(file!,signal));
  }catch(error){if(error instanceof AiProviderError)throw new HttpException(error.message,error.status);throw error;}
  finally{if(file){file.buffer.fill(0);file.buffer=Buffer.alloc(0);}}
 }
}
@Controller('api/account/discovery-interviews') @UseGuards(SessionGuard)
class ClientDiscoveryController{
 constructor(@Inject(DiscoveryService)private s:DiscoveryService){}
 @Get()list(@Req()r:R){return this.s.list(r.account,true);}
 @Post()async create(@Req()r:R,@Body()body:unknown,@Res({passthrough:true})res:Response){try{return await this.s.create(r.account,body,true);}catch(error){const payload=quickReferenceErrorPayload(error);if(!payload)throw error;res.status(payload.statusCode);return payload;}}
 @Get(':id')detail(@Req()r:R,@Param('id')id:string){return this.s.detail(r.account,id,true);}
 @Get(':id/export')file(@Req()r:R,@Param('id')id:string,@Query()query:unknown,@Res()res:Response){return this.s.export(r.account,id,query,res,true);}
}
@Controller('api/team/discovery-interviews') @UseGuards(TeamGuard)
class TeamDiscoveryController{
 constructor(@Inject(DiscoveryService)private s:DiscoveryService,@Inject(QuoteAudioService)private audio:QuoteAudioService){}
 @Get()list(@Req()r:R){return this.s.list(r.account);}
 @Post()create(@Req()r:R,@Body()body:unknown){return this.s.create(r.account,body);}
 @Get('templates')templates(){return this.s.templates(false);}
 @Get('assignees')assignees(@Req()r:R){return this.s.assignees(r.account);}
 @Get(':id')detail(@Req()r:R,@Param('id')id:string){return this.s.detail(r.account,id);}
 @Patch(':id')update(@Req()r:R,@Param('id')id:string,@Body()body:unknown){return this.s.update(r.account,id,body);}
 @Post(':id/clone')clone(@Req()r:R,@Param('id')id:string,@Body()body:unknown){return this.s.clone(r.account,id,body);}
 @Get(':id/versions')versions(@Req()r:R,@Param('id')id:string){return this.s.versions(r.account,id);}
 @Get(':id/versions/:revision')version(@Req()r:R,@Param('id')id:string,@Param('revision')revision:string){return this.s.versions(r.account,id,revision);}
 @Post(':id/approve')approve(@Req()r:R,@Param('id')id:string,@Body()body:unknown){return this.s.approve(r.account,id,body);}
 @Get(':id/export')file(@Req()r:R,@Param('id')id:string,@Query()query:unknown,@Res()res:Response){return this.s.export(r.account,id,query,res);}
 @Get(':id/analysis')analysis(@Req()r:R,@Param('id')id:string){return this.s.analysis(r.account,id);}
 @Post(':id/analyze')analyze(@Req()r:R,@Param('id')id:string,@Body()body:unknown,@Res({passthrough:true})res:Response){return this.s.analyze(r.account,id,body,r,res);}
 @Post(':id/suggestions/:suggestionId/review')review(@Req()r:R,@Param('id')id:string,@Param('suggestionId')suggestionId:string,@Body()body:unknown){return this.s.review(r.account,id,suggestionId,body);}
 @Get(':id/evidence')evidence(@Req()r:R,@Param('id')id:string){return this.s.evidence(r.account,id);}
 @Post(':id/evidence') @UseInterceptors(FileInterceptor('file',{limits:{fileSize:DISCOVERY_EVIDENCE_MAX_BYTES,files:1,fields:2,parts:3,fieldSize:120}}))
 async attachEvidence(@Req()r:R,@Param('id')id:string,@Body()body:unknown,@UploadedFile()file?:Express.Multer.File){try{return await this.s.attachEvidence(r.account,id,body,file);}finally{if(file){file.buffer.fill(0);file.buffer=Buffer.alloc(0);}}}
 @Get(':id/evidence/:evidenceId/file')downloadEvidence(@Req()r:R,@Param('id')id:string,@Param('evidenceId')evidenceId:string,@Res()res:Response){return this.s.downloadEvidence(r.account,id,evidenceId,res);}
 @Post(':id/dictate') @UseInterceptors(FileInterceptor('file',{limits:{fileSize:AUDIO_MAX_BYTES,files:1,fields:3,parts:4,fieldSize:120}}))
 async dictate(@Req()r:R,@Param('id')id:string,@Body()body:unknown,@UploadedFile()file:Express.Multer.File|undefined,@Res({passthrough:true})res:Response){
  try{const input=parse(z.object({questionId:z.string().max(100),consent:z.literal('true'),policyVersion:z.literal(DICTATION_POLICY_VERSION)}).strict(),body);await this.s.dictationQuestion(r.account,id,input.questionId);if(!audioConfig().enabled)throw new HttpException('El dictado no está disponible. Puedes escribir tu respuesta.',503);validateAudioFile(file);return await this.audio.run(r,res,'dictate',signal=>transcribeAudio(file!,signal));}
  catch(error){if(error instanceof AiProviderError)throw new HttpException(error.message,error.status);throw error;}
  finally{if(file){file.buffer.fill(0);file.buffer=Buffer.alloc(0);}}
 }
}
@Controller('api/admin/discovery-templates') @UseGuards(AdminGuard)
class DiscoveryTemplatesController{
 constructor(@Inject(DiscoveryService)private s:DiscoveryService){}
 @Get()list(@Req()r:R){return this.s.draftTemplates(r.account);}
 @Post()save(@Req()r:R,@Body()body:unknown){return this.s.saveTemplate(r.account,body);}
 @Post(':id/publish')publish(@Req()r:R,@Param('id')id:string,@Body()body:unknown){return this.s.publishTemplate(r.account,id,body);}
}
@Controller('api/admin/discovery-pricing') @UseGuards(AdminGuard)
class DiscoveryPricingController{
 constructor(@Inject(DiscoveryService)private s:DiscoveryService){}
 @Get()get(@Req()r:R){return this.s.pricing(r.account);}
 @Patch()save(@Req()r:R,@Body()body:unknown){return this.s.pricing(r.account,body);}
}
@Module({imports:[DatabaseModule,AuthModule,BillingModule,DocumentsModule,QuoteAudioModule],providers:[DiscoveryService],controllers:[PublicDiscoveryController,ClientDiscoveryController,TeamDiscoveryController,DiscoveryTemplatesController,DiscoveryPricingController],exports:[DiscoveryService]})
export class DiscoveryModule{}
