/**
 * Descarga un archivo CSV compatible con Microsoft Excel (UTF-8 con BOM).
 */
export function descargarCsv(
  nombreArchivo: string,
  encabezados: string[],
  filas: Array<Array<string | number>>,
): void {
  const escapar = (valor: string | number): string => {
    const texto = String(valor ?? '')
    if (/[",;\n\r]/.test(texto)) {
      return `"${texto.replace(/"/g, '""')}"`
    }
    return texto
  }

  const contenido = [
    encabezados.map(escapar).join(','),
    ...filas.map((fila) => fila.map(escapar).join(',')),
  ].join('\r\n')

  const blob = new Blob(['\uFEFF' + contenido], {
    type: 'text/csv;charset=utf-8;',
  })
  const url = URL.createObjectURL(blob)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombreArchivo.endsWith('.csv') ? nombreArchivo : `${nombreArchivo}.csv`
  document.body.appendChild(enlace)
  enlace.click()
  document.body.removeChild(enlace)
  URL.revokeObjectURL(url)
}
