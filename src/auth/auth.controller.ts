import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { ApiBody, ApiOperation } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { RecuperacaoSenhaService } from './recuperacao-senha.service';
import { UsuariosService } from '../usuarios/usuarios.service';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  registrarSchema,
  loginSchema,
  RegistrarDto,
  LoginDto,
  solicitarRecuperacaoSchema,
  redefinirSenhaSchema,
  RedefinirSenhaDto,
} from './dto/auth.schemas';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { CurrentUser, UsuarioAutenticado } from './decorators/current-user.decorator';

const campoEmail = { type: 'string', format: 'email' };
const campoSenha = { type: 'string', format: 'password' };

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly usuariosService: UsuariosService,
    private readonly recuperacao: RecuperacaoSenhaService,
  ) {}

  @Post('register')
  @ApiOperation({ summary: 'Criar conta de descartador', security: [] })
  @ApiBody({ schema: {
    type: 'object',
    required: ['nomeCompleto', 'email', 'senha'],
    properties: {
      nomeCompleto: { type: 'string', minLength: 2 },
      email: campoEmail,
      senha: { ...campoSenha, minLength: 6 },
      telefone: { type: 'string', minLength: 8, maxLength: 20 },
    },
  } })
  @UseGuards(ThrottlerGuard)
  registrar(
    @Body(new ZodValidationPipe(registrarSchema)) dto: RegistrarDto,
  ) {
    return this.authService.registrar(dto);
  }

  @Post('login')
  @ApiOperation({ summary: 'Obter token de acesso', security: [] })
  @ApiBody({ schema: {
    type: 'object',
    required: ['email', 'senha'],
    properties: { email: campoEmail, senha: campoSenha },
  } })
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  login(@Body(new ZodValidationPipe(loginSchema)) dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post('recuperar-senha')
  @ApiOperation({ summary: 'Solicitar código de recuperação por email', security: [] })
  @ApiBody({ schema: {
    type: 'object',
    required: ['email'],
    properties: { email: campoEmail },
  } })
  @HttpCode(202)
  @UseGuards(ThrottlerGuard)
  solicitarRecuperacao(
    @Body(new ZodValidationPipe(solicitarRecuperacaoSchema)) dto: { email: string },
  ) {
    return this.recuperacao.solicitar(dto.email);
  }

  @Post('redefinir-senha')
  @ApiOperation({ summary: 'Redefinir a senha com o código recebido', security: [] })
  @ApiBody({ schema: {
    type: 'object',
    required: ['email', 'codigo', 'senha'],
    properties: {
      email: campoEmail,
      codigo: { type: 'string', pattern: '^[a-fA-F0-9]{32}$' },
      senha: { ...campoSenha, minLength: 6, description: 'Até 72 bytes em UTF-8' },
    },
  } })
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  redefinirSenha(@Body(new ZodValidationPipe(redefinirSenhaSchema)) dto: RedefinirSenhaDto) {
    return this.recuperacao.redefinir(dto);
  }

  // Protegida: precisa de um token valido para deslogar aquele usuario
  @Post('logout')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  logout(@CurrentUser() usuario: UsuarioAutenticado) {
    return this.authService.logout(usuario.id);
  }

  // Util para o app validar o token e buscar os dados do usuario logado
  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() usuario: UsuarioAutenticado) {
    return this.usuariosService.verPerfil(usuario.id);
  }
}
