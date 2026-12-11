# Documentación de Ilusia

Ilusia es el sistema de ventas, pedidos, inventario y caja de la tienda. Funciona en el navegador
de la computadora y guarda todo en MongoDB.

| Documento | Para quién | Qué explica |
|---|---|---|
| [Funcionalidad](funcionalidad.md) | Quien usa la aplicación | Cada módulo paso a paso: ventas, pedidos, inventario, caja… |
| [Arquitectura](arquitectura.md) | Quien la mantiene | Las piezas del sistema, cómo viajan y se guardan los datos, la API y la seguridad. |
| [Modelo de datos](datos.md) | Quien la mantiene | Las colecciones de MongoDB y cómo se relacionan. |
| [Instalación y operación](operacion.md) | Quien la instala | Requisitos, configuración, respaldos y problemas comunes. |
| [Cambios](../CHANGELOG.md) | Todos | Qué trae cada versión. |

## En una imagen

```mermaid
flowchart LR
  U(["Tienda"]) --> V["Ventas"]
  U --> P["Pedidos"]
  P -- "al entregar" --> V
  P -- "apartan" --> I["Inventario"]
  V -- "descuentan" --> I
  E["Entradas de mercancía"] -- "suben" --> I
  L["Lista de compras"] -- "propone" --> E
  I -- "por agotarse" --> L
  P -- "lo que falta" --> L
  V & P & E --> C["Caja<br/>corte diario"]
  V & P & I & C --> H["Historial"]
  D["Descuentos"] --> V & P
  K["Clientes"] --> V & P
```

Versión actual: **1.0.0**.
