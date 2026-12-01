import { AlertTriangle, X } from 'lucide-react'
import '../styles/ModalConfirmacionPeligrosa.css'

/**
 * Modal de confirmación para acciones destructivas e irreversibles.
 * Uso:
 * <ModalConfirmacionPeligrosa
 *   titulo="Eliminar usuario"
 *   mensaje={`¿Eliminar a ${nombre}? Esta acción no se puede deshacer.`}
 *   detalle="Se borrarán también sus solicitudes, historial y materias asignadas."
 *   textoConfirmar="ELIMINAR"
 *   cargando={eliminar.isPending}
 *   onCancelar={() => setUsuarioAEliminar(null)}
 *   onConfirmar={() => eliminar.mutate(usuarioAEliminar.id)}
 * />
 */
export default function ModalConfirmacionPeligrosa({
  titulo,
  mensaje,
  detalle,
  textoConfirmar = 'ELIMINAR',
  cargando = false,
  onCancelar,
  onConfirmar,
}) {
  return (
    <div className="modal-peligro-overlay" onClick={onCancelar}>
      <div className="modal-peligro-caja" onClick={e => e.stopPropagation()}>

        <button className="modal-peligro-cerrar" onClick={onCancelar}>
          <X size={18} />
        </button>

        <div className="modal-peligro-icono">
          <AlertTriangle size={28} />
        </div>

        <h3 className="modal-peligro-titulo">{titulo}</h3>
        <p className="modal-peligro-mensaje">{mensaje}</p>

        {detalle && (
          <div className="modal-peligro-detalle">
            {detalle}
          </div>
        )}

        <p className="modal-peligro-aviso">
          Esta acción es <strong>permanente</strong> y no se puede deshacer.
        </p>

        <div className="modal-peligro-botones">
          <button
            className="modal-peligro-btn-cancelar"
            onClick={onCancelar}
            disabled={cargando}
          >
            Cancelar
          </button>
          <button
            className="modal-peligro-btn-confirmar"
            onClick={onConfirmar}
            disabled={cargando}
          >
            {cargando ? 'Eliminando...' : textoConfirmar}
          </button>
        </div>
      </div>
    </div>
  )
}