import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiQuery } from '@nestjs/swagger';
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
          required: ['materialId', 'quantidade', 'pesoKg'],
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

  @Patch(':id/confirmar')
  @ApiOperation({ summary: 'Confirmar recebimento e creditar os pontos do descartador' })
  @ApiBody({ schema: { type: 'object', properties: { observacao: { type: 'string', maxLength: 500 } } } })
  @Roles(PapelUsuario.MEMBRO_ONG, PapelUsuario.ADMIN)
  confirmar(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() usuario: UsuarioAutenticado,
    @Body(new ZodValidationPipe(confirmarEntregaSchema))
    dto: ConfirmarEntregaDto,
  ) {
    return this.entregasService.confirmar(id, usuario, dto.observacao);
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
