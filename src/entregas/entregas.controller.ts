import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { PapelUsuario, StatusEntrega, TipoEntrega } from '@prisma/client';
import { EntregasService } from './entregas.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import {
  CurrentUser,
  UsuarioAutenticado,
} from '../auth/decorators/current-user.decorator';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  confirmarEntregaSchema,
  ConfirmarEntregaDto,
  criarEntregaSchema,
  criarEntregaComFotoSchema,
  CriarEntregaDto,
  listarEntregasSchema,
  ListarEntregasDto,
  listarFilaEntregasSchema,
  ListarFilaEntregasDto,
  recusarEntregaSchema,
  RecusarEntregaDto,
} from './dto/entregas.schemas';

@Controller('entregas')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EntregasController {
  constructor(private readonly entregasService: EntregasService) {}

  @Post()
  @ApiBody({ schema: {
    type: 'object',
    required: ['tipoEntrega', 'itens'],
    properties: {
      tipoEntrega: { type: 'string', enum: Object.values(TipoEntrega) },
      pontoColetaId: { type: 'string', format: 'uuid' },
      enderecoEntregaId: { type: 'string', format: 'uuid' },
      observacao: { type: 'string', maxLength: 500, nullable: true },
      fotoUrl: { type: 'string', format: 'uri', nullable: true },
      dataEntrega: { type: 'string', format: 'date-time' },
      itens: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          required: ['materialId', 'quantidade'],
          properties: {
            materialId: { type: 'string', format: 'uuid' },
            quantidade: { type: 'integer', minimum: 1 },
            pesoKg: { type: 'number', minimum: 0, exclusiveMinimum: true, maximum: 1000 },
          },
        },
      },
    },
  } })
  criar(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Body(new ZodValidationPipe(criarEntregaSchema)) dto: CriarEntregaDto,
  ) {
    return this.entregasService.criar(usuario, dto);
  }

  @Post('com-foto')
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: {
    type: 'object', required: ['dados', 'foto'],
    properties: {
      dados: { type: 'string', description: 'JSON com os dados do descarte' },
      foto: { type: 'string', format: 'binary', description: 'JPEG de até 2 MiB' },
    },
  } })
  @UseInterceptors(FileInterceptor('foto', { limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 1 } }))
  criarComFoto(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Body('dados', new ZodValidationPipe(criarEntregaComFotoSchema)) dto: CriarEntregaDto,
    @UploadedFile() foto?: { buffer: Buffer },
  ) {
    const imagem = foto?.buffer;
    if (!imagem || imagem.length < 5 || !imagem.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ||
        !imagem.subarray(-2).equals(Buffer.from([0xff, 0xd9]))) {
      throw new BadRequestException('Envie uma foto JPEG válida.');
    }
    return this.entregasService.criar(usuario, dto, imagem);
  }

  // Historico de descartes do usuario logado
  @Get()
  @ApiOperation({ summary: 'Consultar o histórico do usuário autenticado' })
  @ApiQuery({ name: 'busca', required: false, description: 'Nome do material ou do ponto de coleta' })
  @ApiQuery({ name: 'status', required: false, enum: StatusEntrega })
  @ApiQuery({ name: 'tipoEntrega', required: false, enum: TipoEntrega })
  @ApiQuery({ name: 'pagina', required: false, schema: { type: 'integer', minimum: 1, default: 1 } })
  @ApiQuery({ name: 'porPagina', required: false, schema: { type: 'integer', minimum: 1, maximum: 100, default: 20 } })
  listarMinhas(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Query(new ZodValidationPipe(listarEntregasSchema)) dto: ListarEntregasDto,
  ) {
    return this.entregasService.listarMinhas(usuario.id, dto);
  }

  // Fila da ONG (rota fixa declarada antes de :id)
  @Get('pendentes')
  @ApiOperation({ summary: 'Consultar fila de recebimentos', description: 'A ONG consulta os próprios pontos. O administrador pode consultar todos.' })
  @ApiQuery({ name: 'pontoColetaId', required: false, schema: { type: 'string', format: 'uuid' } })
  @ApiQuery({ name: 'dataInicial', required: false, schema: { type: 'string', format: 'date-time' } })
  @ApiQuery({ name: 'dataFinal', required: false, schema: { type: 'string', format: 'date-time' } })
  @ApiQuery({ name: 'status', required: false, enum: StatusEntrega })
  @ApiQuery({ name: 'tipoEntrega', required: false, enum: TipoEntrega })
  @ApiQuery({ name: 'pagina', required: false, type: Number })
  @ApiQuery({ name: 'porPagina', required: false, type: Number })
  @Roles(PapelUsuario.MEMBRO_ONG, PapelUsuario.ADMIN)
  listarPendentes(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Query(new ZodValidationPipe(listarFilaEntregasSchema)) dto: ListarFilaEntregasDto,
  ) {
    return this.entregasService.listarPendentesDaOng(usuario, dto);
  }

  @Get(':id')
  buscarPorId(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    return this.entregasService.buscarPorId(id, usuario);
  }

  @Get(':id/foto')
  @Header('Cache-Control', 'private, no-store')
  buscarFoto(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    return this.entregasService.buscarFoto(id, usuario);
  }

  @Patch(':id/confirmar')
  @ApiOperation({ summary: 'Confirmar recebimento e creditar os pontos do descartador' })
  @ApiBody({ schema: { type: 'object', properties: {
    observacao: { type: 'string', maxLength: 500 },
    pesagens: { type: 'array', items: { type: 'object', required: ['itemId', 'pesoKg'], properties: {
      itemId: { type: 'string', format: 'uuid' }, pesoKg: { type: 'number', minimum: 0.001, maximum: 1000 },
    } } },
  } } })
  @Roles(PapelUsuario.MEMBRO_ONG, PapelUsuario.ADMIN)
  confirmar(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() usuario: UsuarioAutenticado,
    @Body(new ZodValidationPipe(confirmarEntregaSchema))
    dto: ConfirmarEntregaDto,
  ) {
    return this.entregasService.confirmar(id, usuario, dto.observacao, dto.pesagens);
  }

  @Patch(':id/cancelar')
  cancelar(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    return this.entregasService.cancelar(id, usuario);
  }

  @Patch(':id/recusar')
  @ApiOperation({ summary: 'Recusar recebimento com motivo' })
  @ApiBody({ schema: {
    type: 'object',
    required: ['motivo'],
    properties: { motivo: { type: 'string', minLength: 1, maxLength: 500 } },
  } })
  @Roles(PapelUsuario.MEMBRO_ONG, PapelUsuario.ADMIN)
  recusar(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() usuario: UsuarioAutenticado,
    @Body(new ZodValidationPipe(recusarEntregaSchema)) dto: RecusarEntregaDto,
  ) {
    return this.entregasService.recusar(id, usuario, dto.motivo);
  }
}
