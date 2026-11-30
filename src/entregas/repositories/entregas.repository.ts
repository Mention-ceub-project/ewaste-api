import {
  Endereco,
  Entrega,
  EntregaMaterial,
  Material,
  PontoColeta,
  StatusEntrega,
  TipoEntrega,
} from '@prisma/client';
import { CriarNotificacaoData } from '../../notificacoes/repositories/notificacoes.repository';
import { CreditarPontosData } from '../../gamificacao/repositories/gamificacao.repository';

export type EntregaCompleta = Entrega & {
  materiais: (EntregaMaterial & { material: Material })[];
  foto?: { entregaId: string } | null;
  pontoColeta: PontoColeta | null;
  endereco: Endereco | null;
  confirmador: { nomeCompleto: string } | null;
  usuario: {
    id: string;
    nomeCompleto: string;
    email: string;
    telefone: string | null;
  };
};

export type ItemEntregaData = {
  materialId: string;
  quantidade: number;
  pesoKg: number;
};

export type CriarEntregaData = {
  usuarioId: string;
  tipoEntrega: TipoEntrega;
  pontoColetaId?: string | null;
  enderecoEntregaId?: string | null;
  observacao?: string | null;
  fotoUrl?: string | null;
  foto?: Buffer;
  dataEntrega?: Date | null;
  // Snapshots calculados no momento do registro
  pontosGerados: number;
  co2Evitado: number;
  aguaEconomizada: number;
  energiaEconomizada: number;
  itens: (Omit<ItemEntregaData, 'pesoKg'> & { pesoKg?: number })[];
};

export type AtualizarStatusData = {
  status: StatusEntrega;
  confirmadoPor?: string | null;
  confirmadoEm?: Date | null;
  observacaoConfirmacao?: string | null;
  motivoRecusa?: string;
};

export type ConfirmarEntregaData = {
  confirmadoPor: string;
  confirmadoEm: Date;
  observacaoConfirmacao: string | null;
  credito: CreditarPontosData;
  notificacao: CriarNotificacaoData;
  pesagem?: {
    itens: { itemId: string; pesoKg: number }[];
    pontosGerados: number;
    co2Evitado: number;
    aguaEconomizada: number;
    energiaEconomizada: number;
  };
};

export type ListarEntregasFiltros = {
  usuarioId?: string;
  busca?: string;
  pontosColetaIds?: string[];
  status?: StatusEntrega;
  tipoEntrega?: TipoEntrega;
  dataInicial?: Date;
  dataFinal?: Date;
  pagina: number;
  porPagina: number;
};

// Contrato de persistencia das entregas (descartes)
export abstract class EntregasRepository {
  abstract criar(dados: CriarEntregaData): Promise<EntregaCompleta>;
  abstract buscarPorId(id: string): Promise<EntregaCompleta | null>;
  abstract buscarFoto(id: string): Promise<{ imagem: Buffer } | null>;
  abstract listar(
    filtros: ListarEntregasFiltros,
  ): Promise<{ itens: EntregaCompleta[]; total: number }>;
  abstract confirmarPendente(
    id: string,
    dados: ConfirmarEntregaData,
  ): Promise<EntregaCompleta | null>;
  abstract atualizarStatusPendente(
    id: string,
    dados: AtualizarStatusData,
    notificacao?: CriarNotificacaoData,
  ): Promise<EntregaCompleta | null>;
}
