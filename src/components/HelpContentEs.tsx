import { apiBaseUrl } from '../api/config';
import { AGENT_THESES_PER_RUN, AGENT_THESES_PER_WEEK_BY_AGENT } from '../models/agent';
import { OpportunityStatusTag } from '../models/opportunity';
import {
  ConditionExamples,
  LinksGuide,
  MORE_TRIGGER_EXAMPLES,
  More,
  OtherSourcesGuide,
  TradingViewGuide,
  WalkthroughGuide,
} from './HelpGuide';
import {
  CallbackCatalog,
  CancelReasonCatalog,
  LifecycleDiagram,
  Recipe,
  Section,
  SectionLink,
  cancelBodyExample,
  hookBodyExample,
} from './HelpShared';
import { StatusBadge } from './StatusBadge';

// Cuerpo de la ayuda en espanol. La version en ingles es HelpContentEn.tsx: al cambiar el comportamiento de C-TRD
// hay que actualizar las dos (ver el comentario de HelpPage.tsx)
export function HelpContentEs() {
  return (
    <>

      <Section id="ayuda-resumen" title="Como encaja todo">
        <ol className="help-pipeline">
          <li>
            <strong>Trigger</strong>
            <span>
              La senal tecnica: una alerta de TradingView (o de n8n, un script…) sobre un asset, con una accion (compra,
              venta…).
            </span>
          </li>
          <li>
            <strong>Oportunidad</strong>
            <span>Cada alerta del trigger abre una oportunidad, que copia los datos del trigger y sus condiciones.</span>
          </li>
          <li>
            <strong>Condiciones</strong>
            <span>El contexto: consultan una API cada cierto tiempo y quedan Activas o Inactivas.</span>
          </li>
          <li>
            <strong>Callback</strong>
            <span>La funcion que lee la respuesta de la API y decide si la condicion se cumple (si o no).</span>
          </li>
        </ol>
        <p>
          La idea: el trigger dice <em>cuando mirar</em> (precio y analisis tecnico) y las condiciones dicen{' '}
          <em>si el contexto acompana</em> (macro, sentimiento, interes, opciones…). Una oportunidad solo pasa a{' '}
          <strong>Activa</strong> cuando ambas cosas coinciden antes de que se acabe el tiempo, y se cierra sola al
          vencer (<strong>Finalizada</strong>) o antes con una alerta de cancelacion (<strong>Cancelada</strong>).
        </p>

        <h3>Un ejemplo: el ojeador de futbol</h3>
        <p>
          Piensa en un ojeador. Que un jugador haga una buena jugada no basta para ficharlo: primero lo sigue unos
          partidos y comprueba que todo lo demas acompana. C-TRD hace lo mismo con cada senal.
        </p>
        <div className="table-wrap">
          <table className="table help-table table--cards table--cards-single">
            <thead>
              <tr>
                <th scope="col">En el futbol</th>
                <th scope="col">En C-TRD</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="cell--main">El ojeador ve a un jugador que destaca en un partido</td>
                <td data-label="En C-TRD">Llega la alerta del <strong>trigger</strong></td>
              </tr>
              <tr>
                <td className="cell--main">Abre una ficha de seguimiento de ese jugador</td>
                <td data-label="En C-TRD">Nace la <strong>oportunidad</strong> En Curso, con copia del trigger y sus condiciones</td>
              </tr>
              <tr>
                <td className="cell--main">Lo que mira antes de recomendarlo: forma fisica, actitud, rendimiento en los partidos siguientes</td>
                <td data-label="En C-TRD">Las <strong>condiciones</strong>: contexto que se consulta cada cierto tiempo</td>
              </tr>
              <tr>
                <td className="cell--main">El criterio con el que decide si cada punto esta bien o mal</td>
                <td data-label="En C-TRD">El <strong>callback</strong>: lee la respuesta de la API y dice si o no</td>
              </tr>
              <tr>
                <td className="cell--main">Tiene hasta que cierre el mercado de fichajes</td>
                <td data-label="En C-TRD">La <strong>expiracion</strong>: maximo de velas × duracion de la vela</td>
              </tr>
              <tr>
                <td className="cell--main">Todo cumple antes del cierre: recomienda el fichaje</td>
                <td data-label="En C-TRD">La oportunidad pasa a <strong>Activa</strong></td>
              </tr>
              <tr>
                <td className="cell--main">Cierra el mercado sin que todo cumpla: archiva la ficha</td>
                <td data-label="En C-TRD"><strong>Expirada</strong></td>
              </tr>
              <tr>
                <td className="cell--main">La recomendacion sigue en pie hasta que cierra el mercado, aunque despues tenga un mal partido</td>
                <td data-label="En C-TRD"><strong>Finalizada</strong> al vencer; una Activa no vuelve atras</td>
              </tr>
              <tr>
                <td className="cell--main">Se lesiona o lo ficha otro club: retira la ficha</td>
                <td data-label="En C-TRD"><strong>Cancelada</strong> con una alerta de cancelacion</td>
              </tr>
              <tr>
                <td className="cell--main">Verlo destacar otra vez no abre una segunda ficha mientras la primera siga abierta</td>
                <td data-label="En C-TRD"><strong>Una oportunidad viva por trigger</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
        <More title="Y los agentes de IA? El departamento de scouting">
          <ul className="help-list">
            <li>
              <strong>Los agentes</strong> son el departamento de scouting: a partir de una tesis proponen a quien seguir
              y con que criterios (un trigger con su codigo Pine y sus condiciones).
            </li>
            <li>
              <strong>El agente financiero (Financial Judge)</strong> es el analista de video: antes de que nadie firme,
              revisa como habria jugado en partidos pasados (el backtest) y lo aprueba, lo descarta o pide otro informe
              (un trigger corregido).
            </li>
            <li>
              <strong>El super usuario</strong> es el director deportivo: nada se firma sin su aprobacion en 
              <a href="#/agentes/revision">Revision de agentes</a>, y su motivo al rechazar es lo que lee el departamento
              para no volver a proponer lo mismo (ver <SectionLink id="ayuda-agentes">Agentes de IA</SectionLink>).
            </li>
          </ul>
        </More>
      </Section>

      <Section id="ayuda-ciclo" title="Ciclo de vida de una oportunidad">
        <LifecycleDiagram />

        <div className="table-wrap">
          <table className="table help-table table--cards table--cards-single">
            <thead>
              <tr>
                <th scope="col">Estado</th>
                <th scope="col">Cuando entra</th>
                <th scope="col">Precio que guarda</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="cell--main">
                  <StatusBadge tag={OpportunityStatusTag.Ongoing} label="En Curso" />
                </td>
                <td data-label="Cuando entra">
                  Llega la alerta y el trigger tiene condiciones. Desde ese momento corre el plazo de expiracion.
                </td>
                <td data-label="Precio que guarda">
                  <strong>Disparo</strong>: el <code>price</code> que envio TradingView.
                </td>
              </tr>
              <tr>
                <td className="cell--main">
                  <StatusBadge tag={OpportunityStatusTag.Active} label="Activa" />
                </td>
                <td data-label="Cuando entra">
                  En un ciclo del cronjob todas sus condiciones estan Activas y todavia no vencio. Si el trigger no tiene
                  condiciones, la oportunidad nace directamente Activa.
                </td>
                <td data-label="Precio que guarda">
                  <strong>Activacion</strong>: precio de mercado del asset al activarse (si no se pudo obtener, queda
                  vacio). Sin condiciones, el mismo precio de la alerta.
                </td>
              </tr>
              <tr>
                <td className="cell--main">
                  <StatusBadge tag={OpportunityStatusTag.Expired} label="Expirada" />
                </td>
                <td data-label="Cuando entra">
                  Seguia En Curso cuando paso su fecha de expiracion: las condiciones no se cumplieron a tiempo. Es un
                  estado final.
                </td>
                <td data-label="Precio que guarda">—</td>
              </tr>
              <tr>
                <td className="cell--main">
                  <StatusBadge tag={OpportunityStatusTag.Finished} label="Finalizada" />
                </td>
                <td data-label="Cuando entra">
                  Seguia Activa cuando paso su fecha de expiracion (cronjob, cada minuto). Es un estado final.
                </td>
                <td data-label="Precio que guarda">
                  <strong>Cierre</strong>: precio de mercado del asset al finalizar (si no se pudo obtener, queda vacio).
                </td>
              </tr>
              <tr>
                <td className="cell--main">
                  <StatusBadge tag={OpportunityStatusTag.Canceled} label="Cancelada" />
                </td>
                <td data-label="Cuando entra">
                  Llega una alerta del trigger con <code>idCancel</code> mientras la oportunidad esta En Curso o Activa.
                  Guarda tambien el motivo. Es un estado final (ver <SectionLink id="ayuda-cancelar">Cancelar</SectionLink>
                  ).
                </td>
                <td data-label="Precio que guarda">
                  <strong>Cierre</strong>: el <code>price</code> que envio TradingView en la alerta de cancelacion.
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <h3>Reglas que conviene recordar</h3>
        <ul className="help-list">
          <li>
            El cronjob corre <strong>cada minuto</strong>: evalua las condiciones que tocan, copia su estado a las
            oportunidades En Curso, activa las que tienen todo en verde, expira las En Curso vencidas y finaliza las
            Activas vencidas.
          </li>
          <li>
            <strong>Expiracion = maximo de velas × duracion de la vela del trigger</strong>, contado desde la alerta. Ej:
            5 velas de 4 horas = 20 h. Es a la vez el plazo para que se cumplan las condiciones y la vida maxima de la
            oportunidad: no se alarga al activarse, asi que una que se activa tarde queda Activa menos tiempo.
          </li>
          <li>
            Solo hay <strong>una oportunidad viva por trigger</strong>: si ya tiene una En Curso o Activa, una nueva alerta
            no crea otra (C-TRD responde con el id de la existente). Cuando se cierra (Expirada, Finalizada o
            Cancelada), la siguiente alerta abre una nueva.
          </li>
          <li>
            Una oportunidad Activa <strong>no vuelve atras</strong> aunque despues una condicion se desactive: sigue
            Activa hasta que vence (Finalizada) o se cancela.
          </li>
          <li>
            La oportunidad guarda una <strong>copia</strong> de los datos del trigger al nacer: editar el trigger no
            cambia las oportunidades que ya existen. Lo que si se actualiza es el estado de sus condiciones.
          </li>
          <li>Todos los precios estan en USD y las fechas se guardan en UTC (aqui se muestran en tu hora local).</li>
        </ul>
      </Section>

      <Section id="ayuda-triggers" title="Triggers y alertas de TradingView">
        <p>
          Un trigger define el asset, la accion, la temporalidad de vela, el maximo de velas y, opcionalmente, una lista
          de condiciones. Para que funcione hay que crear una alerta en TradingView (ver{' '}
          <SectionLink id="ayuda-tradingview">TradingView</SectionLink>) u otro sistema (ver{' '}
          <SectionLink id="ayuda-origenes">n8n y otros origenes</SectionLink>) que llame al webhook:
        </p>
        <dl className="kv kv--wide">
          <dt>Webhook</dt>
          <dd>
            <code>POST {apiBaseUrl}/hook/trigger</code>
          </dd>
          <dt>Mensaje</dt>
          <dd>
            <pre className="code-block">{hookBodyExample()}</pre>
          </dd>
        </dl>
        <ul className="help-list">
          <li>
            <code>idWebhook</code> y <code>price</code> (mayor a 0) son obligatorios. El <code>idWebhook</code> se
            muestra al crear o editar el trigger (no aparece en el listado). <code>metadatos</code> es un objeto libre
            que se guarda en la oportunidad.
          </li>
          <li>
            <code>stopLoss</code> y <code>takeProfit</code> son opcionales: listas de objetivos con <code>price</code>{' '}
            (mayor a 0) y <code>probability</code> opcional. Solo se guardan cuando la alerta crea la oportunidad; si ya
            habia una viva, se ignoran.
          </li>
          <li>
            <strong>Editar un trigger crea una version nueva con otro id</strong> y deja la anterior inactiva, pero
            conserva el <code>idWebhook</code>: la alerta no cambia y C-TRD la asigna a la version vigente. El historial
            se ve en{' '}
            <a href="#/triggers">Triggers</a> → detalle → <em>Mostrar detalle de versiones</em>.
          </li>
          <li>
            La regla de una oportunidad viva es por id: la version nueva puede abrir una oportunidad aunque la version
            anterior tenga una En Curso.
          </li>
          <li>
            El trigger puede guardar su <strong>codigo Pine</strong>. Al guardarlo, <code>{'{{ID_WEBHOOK}}'}</code> se
            reemplaza por el <code>idWebhook</code> del trigger, asi que el codigo ya trae el mensaje listo para la
            alerta. Al editar, si el codigo queda vacio se conserva el anterior.
          </li>
        </ul>
      </Section>

      <Section id="ayuda-tradingview" title="Que es TradingView y como conectarlo">
        <TradingViewGuide />
      </Section>

      <Section id="ayuda-origenes" title="Otros origenes: n8n, scripts y alertas manuales">
        <OtherSourcesGuide />
      </Section>

      <Section id="ayuda-visibilidad" title="Usuarios y visibilidad">
        <p>
          La sesion es opcional. Solo el <strong>super usuario</strong> crea y edita triggers, crea condiciones y sube
          los CSV de Google Trends. Cada trigger y condicion guarda el usuario que lo creo y una{' '}
          <strong>visibilidad</strong> que decide quien ve sus oportunidades:
        </p>
        <dl className="kv kv--wide">
          <dt>Privado</dt>
          <dd>Solo el usuario que lo creo.</dd>
          <dt>Publico</dt>
          <dd>Todos, tambien quienes entran sin sesion.</dd>
          <dt>Lista privada</dt>
          <dd>El usuario que lo creo y los usuarios de la lista (ids de usuarios activos).</dd>
        </dl>
        <ul className="help-list">
          <li>
            Sin sesion, <a href="#/">Oportunidades</a> muestra solo las publicas. Con sesion muestra tambien las tuyas y
            las de las listas privadas donde estas. Los totales por estado cuentan solo las que puedes ver.
          </li>
          <li>
            La oportunidad copia el usuario y la visibilidad del trigger cuando nace. La visibilidad se elige al crear el
            trigger; editarlo crea una version nueva con el mismo usuario y la misma visibilidad.
          </li>
          <li>
            Los triggers y oportunidades creados antes de los usuarios no tienen visibilidad: esas oportunidades no las
            ve nadie, y las nuevas de esos triggers tampoco.
          </li>
          <li>
            Hoy solo las oportunidades se filtran por visibilidad; los listados de triggers y condiciones no. Las
            condiciones si se filtran por estado: sin sesion o sin privilegio solo se ven las Activas e Inactivas; las
            pendientes de aprobacion y las no aprobadas solo las ve el super usuario.
          </li>
        </ul>
      </Section>

      <Section id="ayuda-cancelar" title="Cancelar una oportunidad">
        <p>
          Una oportunidad En Curso o Activa se cancela con otra alerta de TradingView al mismo webhook, con el id del
          webhook del trigger y una <strong>razon de cancelacion</strong> en <code>idCancel</code>. Sirve, por ejemplo, para una
          alerta de invalidacion de la senal (perdida de un nivel, cruce contrario…).
        </p>
        <dl className="kv kv--wide">
          <dt>Webhook</dt>
          <dd>
            <code>POST {apiBaseUrl}/hook/trigger</code>
          </dd>
          <dt>Mensaje</dt>
          <dd>
            <pre className="code-block">{cancelBodyExample()}</pre>
          </dd>
        </dl>
        <ul className="help-list">
          <li>
            La oportunidad pasa a <strong>Cancelada</strong> de inmediato y guarda el <code>price</code> como precio de
            cierre y el motivo, que se ve en el detalle de la oportunidad.
          </li>
          <li>
            Con <code>idCancel</code> la alerta nunca crea una oportunidad: si el trigger no tiene una En Curso o Activa,
            C-TRD rechaza la alerta.
          </li>
          <li>
            Cancela la oportunidad viva <strong>de la version vigente</strong> del trigger: una oportunidad abierta por
            una version anterior (antes de editarlo) ya no se puede cancelar con la alerta.
          </li>
        </ul>
        <h3>Razones de cancelacion disponibles</h3>
        <CancelReasonCatalog />
      </Section>

      <Section id="ayuda-condiciones" title="Que es una condicion">
        <p>
          Una condicion es una pregunta sobre el contexto del mercado que C-TRD se hace periodicamente. Se arma con:
        </p>
        <ul className="help-list">
          <li>
            <strong>Una API</strong> de un proveedor (FRED, Polymarket, Alpha Vantage, Google Trends…) con sus
            parametros (serie, mercado, asset…).
          </li>
          <li>
            <strong>Un callback</strong> que lee la respuesta y contesta si o no. Algunos callbacks aceptan{' '}
            <strong>parametros</strong> (ej: un umbral) que se fijan al crear la condicion; si no se envian se usa su
            valor por defecto.
          </li>
          <li>
            <strong>Un intervalo</strong> (minimo 60 s): cada cuanto se vuelve a preguntar.
          </li>
          <li>
            <strong>Un tag unico, un nombre y un tipo</strong> (catalogo de tipos de condicion: macro, politica
            monetaria, sentimiento…) para identificarla y clasificarla.
          </li>
        </ul>
        <p>Como se comporta:</p>
        <ul className="help-list">
          <li>
            Nace <strong>Inactiva</strong>. En cada evaluacion queda <strong>Activa</strong> si el callback dice si e{' '}
            <strong>Inactiva</strong> si dice no.
          </li>
          <li>
            Es un <strong>estado, no un evento</strong>: puede pasar de Activa a Inactiva y volver. Si ya esta Activa
            cuando llega la alerta, la oportunidad la copia Activa y puede activarse en el siguiente minuto.
          </li>
          <li>
            Si la API falla o el callback da error, <strong>el estado no cambia</strong> y se reintenta en el siguiente
            intervalo. La ultima evaluacion se ve en <a href="#/condiciones">Condiciones</a>.
          </li>
          <li>
            Es <strong>compartida</strong>: la misma condicion puede estar en muchos triggers y se evalua una sola vez
            para todos.
          </li>
        </ul>
        <h3>Condiciones de webhook</h3>
        <p>
          En vez de una API y un callback, el status lo puede mandar un <strong>sistema externo</strong> (n8n, un
          script, otro servicio). Al crear la condicion se elige el origen <em>Webhook</em> y C-TRD muestra su{' '}
          <code>idWebhook</code>; el sistema externo llama a <code>POST /hook/condition</code> con{' '}
          <code>{'{"idWebhook": "...", "tagStatus": "STATUS-ACTIVE"}'}</code> (o <code>STATUS-INACTIVE</code>) y una{' '}
          <code>metadata</code> opcional.
        </p>
        <ul className="help-list">
          <li>
            El intervalo es el <strong>vencimiento</strong> del status Activo: cada llamada lo renueva (heartbeat) y si
            el hook deja de llamar, el cronjob la pasa a Inactiva.
          </li>
          <li>
            El <code>idWebhook</code> funciona como clave: solo lo ven el dueño de la condicion y el super usuario. Una
            condicion pendiente de aprobacion o rechazada no acepta llamadas.
          </li>
        </ul>
        <h3>Eliminar y revivir</h3>
        <ul className="help-list">
          <li>
            Una condicion o un trigger <strong>Activo o Inactivo</strong> se puede eliminar (queda{' '}
            <em>Eliminado</em>, no se borra). Las oportunidades En Curso se cancelan con la razon "La oportunidad fue
            eliminada."; las Activas siguen su ciclo de vida.
          </li>
          <li>
            Eliminar una condicion <strong>elimina tambien los triggers que la usan</strong>. El webhook no dispara un
            trigger eliminado ni acepta una condicion eliminada, y ningun trigger puede usarla.
          </li>
          <li>
            <strong>Revivir</strong> una condicion la deja Inactiva; sus triggers se reviven aparte (en{' '}
            <a href="#/triggers">Triggers</a>, vista <em>Eliminados</em>) y vuelven a Activo solo si todas sus
            condiciones estan vivas y aprobadas. Un trigger eliminado no se puede editar hasta revivirlo.
          </li>
        </ul>
        <ConditionExamples />
      </Section>

      <Section id="ayuda-callbacks" title="Callbacks: como se relacionan con las condiciones">
        <ol className="help-pipeline">
          <li>
            <strong>API</strong>
            <span>Hace la peticion con los parametros de la condicion.</span>
          </li>
          <li>
            <strong>Formato de respuesta</strong>
            <span>Cada API declara la forma de su respuesta (ej: FRED_SERIES_OBSERVATIONS).</span>
          </li>
          <li>
            <strong>Callback</strong>
            <span>Solo los callbacks que saben leer ese formato se pueden elegir para esa API.</span>
          </li>
          <li>
            <strong>Si / No</strong>
            <span>Pone la condicion en Activa o Inactiva.</span>
          </li>
        </ol>
        <ul className="help-list">
          <li>
            Una misma API sirve para varias condiciones con <strong>distintos callbacks</strong>: la serie de FRED puede
            usarse para "en subida" o "en bajada", y con distintos parametros (otra serie).
          </li>
          <li>
            Algunos callbacks tienen <strong>parametros</strong> que se fijan en cada condicion: los de umbral de Fear and
            Greed y de dominancia (BTC, USDT, OTHERS2, OTHERS3) reciben el umbral, con su rango validado al crearla. Asi
            "Fear and Greed menor a 25" y "menor a 15" son dos condiciones con el mismo callback.
          </li>
          <li>
            Los demas tienen el umbral fijo (ej: Polymarket 60% o mas, bandas de Fear and Greed). Un umbral fijo
            distinto o una logica nueva requiere agregar un callback en C-TRD.
          </li>
        </ul>
        <h3>Callbacks disponibles por API</h3>
        <CallbackCatalog />
      </Section>

      <Section id="ayuda-senales" title="Como combinar condiciones para senales complejas">
        <div className="help-grid">
          <div className="help-card">
            <h3>Y (todas)</h3>
            <p>
              Es lo nativo: un trigger con varias condiciones solo se activa cuando <strong>todas</strong> estan Activas a
              la vez. Cada condicion que agregas filtra mas senales.
            </p>
          </div>
          <div className="help-card">
            <h3>O (alguna)</h3>
            <p>
              Crea <strong>varios triggers</strong> con el mismo asset y accion pero distintas condiciones, cada uno con
              su alerta en TradingView. Se activa el que encuentre su contexto primero.
            </p>
          </div>
          <div className="help-card">
            <h3>NO (negacion)</h3>
            <p>
              Usa el <strong>callback opuesto</strong>: zona baja en lugar de alta, bajada en lugar de subida. Ojo: no
              siempre cubren todo (en la FED puede que ninguna opcion llegue a 60%).
            </p>
          </div>
          <div className="help-card">
            <h3>Rangos</h3>
            <p>
              Fear and Greed tiene bandas que no se solapan. "Miedo o miedo extremo" es un O: dos triggers, uno con cada
              banda.
            </p>
          </div>
          <div className="help-card">
            <h3>Ventana de tiempo</h3>
            <p>
              El maximo de velas es el tiempo que das al contexto para alinearse despues de la alerta. Pocas velas =
              confirmacion inmediata; muchas = esperar a que el contexto acompane.
            </p>
          </div>
          <div className="help-card">
            <h3>Intervalo vs ventana</h3>
            <p>
              El intervalo de la condicion debe ser bastante menor que la ventana del trigger, y coherente con lo que
              cambia el dato: una serie mensual de FRED no necesita evaluarse cada minuto.
            </p>
          </div>
        </div>
        <p className="muted small">
          Una misma estrategia en varias temporalidades = un trigger por temporalidad, reutilizando las mismas
          condiciones.
        </p>
      </Section>

      <Section id="ayuda-recetas" title="Ejemplos de senales">
        <p className="muted small">
          Usan callbacks que existen en C-TRD; cada uno necesita que su API este configurada (mira el catalogo de arriba).
        </p>
        <div className="help-grid">
          <Recipe
            title="Compra en capitulacion"
            trigger="RSI en sobreventa en diario (TradingView), accion de compra/acumulacion, 5 velas de 1 dia."
            conditions={['Fear and Greed: Extreme Fear', 'FED: bajada de tasa probable']}
            idea="Panico en el sentimiento mientras el mercado descuenta liquidez a favor."
          />
          <Recipe
            title="Corto por liquidez que se contrae"
            trigger="Perdida de soporte en BTC, accion de venta, 3 velas de 1 dia."
            conditions={['FED: subida de tasa probable', 'Serie de FRED en bajada (ej: M2)', 'Dominancia de stablecoins mayor a 12%']}
            idea="El dinero sale del riesgo: tasas al alza, menos liquidez y refugio en stablecoins."
          />
          <Recipe
            title="Euforia minorista: distribuir"
            trigger="Maximo de rango en 4 horas, accion de venta parcial, 6 velas de 4 horas."
            conditions={['CSV de Google Trends en nuevo maximo', 'Fear and Greed: Extreme Greed']}
            idea="Cuando todo el mundo busca el activo y el sentimiento esta al limite, el riesgo se asimetriza."
          />
          <Recipe
            title="Rebote con cobertura en opciones"
            trigger="Rebote en soporte de una accion (ej: AAPL), accion de compra, 4 velas de 1 dia."
            conditions={['Put/Call ratio extremo']}
            idea="Un put/call extremo suele marcar exceso de cobertura o de euforia: confirma que el soporte es relevante."
          />
        </div>
        <More title="Mas ejemplos (umbrales, macro, n8n y sin condiciones)">
          <div className="help-grid">
            {MORE_TRIGGER_EXAMPLES.map((example) => (
              <Recipe key={example.title} {...example} />
            ))}
          </div>
        </More>
      </Section>

      <Section id="ayuda-recorrido" title="Un caso completo, minuto a minuto">
        <WalkthroughGuide />
      </Section>

      <Section id="ayuda-agentes" title="Agentes de IA">
        <p>
          Los agentes convierten ideas de inversion en condiciones y un trigger con su codigo Pine. Todo lo que crean
          queda pendiente hasta que el super usuario lo revisa: las condiciones, <strong>Pendientes de aprobacion</strong>; el
          trigger, primero <strong>Pendiente del agente financiero</strong>.
        </p>
        <ol className="help-list">
          <li>
            En <a href="#/agentes/tesis">Tesis de agentes</a> agregas una tesis (asset, accion e idea en texto libre). La
            empresa de agentes tambien propone tesis, con el rol que la propuso y su motivo, hasta{' '}
            {AGENT_THESES_PER_WEEK_BY_AGENT} por semana; el filtro <em>Origen</em> las separa de las tuyas. Todas forman
            una sola cola: la mas antigua primero, sin prioridad por origen. Solo se pueden borrar las pendientes.
          </li>
          <li>
            Cada jueves por la noche, antes de la cola, corre la empresa de agentes: tres analistas (macroeconomista, de
            tendencias y financiero) proponen ideas y un CEO elige cuales pasan a ser tesis o propuestas, descarta el
            resto con un motivo y escribe un memo. En <a href="#/agentes/empresa">Empresa de agentes</a> ves el memo, las
            ideas y los errores de cada semana; el memo tambien llega como notificacion. Si la corrida falla no hay memo
            y no se crea nada.
          </li>
          <li>
            Despues la corrida toma las {AGENT_THESES_PER_RUN} tesis pendientes mas antiguas; el resto
            espera a la semana siguiente. Los agentes (Condition Designer, Trigger Composer y Pine Author) disenan las condiciones, el
            trigger y el codigo, y C-TRD valida cada salida. Si Claude no esta disponible, la tesis vuelve a la cola.
          </li>
          <li>
            No hace falta esperar al jueves. En <a href="#/agentes/demanda">Corridas a demanda</a> pides que corra ahora
            la empresa de agentes (analistas, CEO y memo) o los agentes de las tesis (la cola y despues el agente
            financiero). El runner revisa los pedidos cada 5 minutos y ejecuta uno a la vez; uno pendiente se puede
            cancelar. Maximo 5 pedidos en 24 horas y uno abierto por flujo, porque gastan el mismo plan de Claude que la
            corrida semanal. En la misma pagina dejas <em>instrucciones</em> a la empresa (ideas, assets o riesgos a
            estudiar, hasta 10 pendientes): no inician nada; las lee la siguiente corrida de la empresa, semanal o a
            demanda, el CEO dice en el memo que hizo con cada una y quedan leidas solo si esa corrida termina bien.
            Orientan lo que estudia la empresa pero no cambian sus reglas ni sus cupos.
          </li>
          <li>
            En <a href="#/agentes/corridas">Corridas de agentes</a> ves cada intento de cada agente, los problemas que se
            encontraron y que condiciones y trigger se crearon. Una corrida puede terminar Exitosa, Fallida o con{' '}
            <em>Requiere informacion</em> si la tesis no alcanzaba para disenar la senal.
          </li>
          <li>
            Cada trigger nuevo se prueba solo: su backtest se encola al crearlo si ya existe el dataset de su asset y
            temporalidad, o al subir ese dataset en <a href="#/backtesting/datasets">Datasets</a> (costos de 10 pb de
            comision y 5 pb de deslizamiento). Con el resultado, el agente financiero (Financial Judge) lo aprueba (pasa a{' '}
            <em>Pendiente de aprobacion</em>), lo rechaza o pide cambios; en esos dos casos queda <em>No aprobado</em> con su
            resumen en <em>Revisiones</em> y, si pidio cambios, los agentes crean un trigger corregido que vuelve a
            esperarlo y la corrida pasa a apuntar a el (maximo 2 correcciones por tesis; despues se rechaza). Solo puede
            aprobar si se cumplen todos los gates, calculados sin IA sobre las operaciones del trigger solo: al menos 10
            operaciones cerradas, R promedio positivo (tambien en el ultimo 30%), caida maxima de hasta 15R y que el 10%
            mejor no aporte mas del 70% de la ganancia. Su veredicto, con los gates y el enlace al backtest, es un paso
            de la corrida. Si el codigo Pine no corre, vuelve al Pine Author sin pasar por el juez.
          </li>
          <li>
            En <a href="#/agentes/revision">Revision de agentes</a> apruebas o rechazas, tambien los que aun esperan al
            agente financiero (pestana <em>Agente financiero</em>; <em>Ver backtests</em> abre sus corridas). Mientras esten pendientes, el
            cronjob no evalua esas condiciones y el webhook rechaza esos triggers. Cada revision queda en la seccion{' '}
            <em>Revisiones</em> del detalle de la corrida.
          </li>
        </ol>
        <ul className="help-list">
          <li>
            <strong>Aprobar un trigger</strong> lo deja Activo y aprueba sus condiciones pendientes, que pasan a Inactivas
            y empiezan a evaluarse. Despues crea la alerta en TradingView con el codigo Pine del trigger.
          </li>
          <li>
            <strong>Rechazar</strong> exige un motivo (hasta 2000 caracteres): la empresa de agentes lo lee para no volver
            a proponer lo mismo. No se puede deshacer: queda <em>No aprobado</em>, no se borra, y ninguna condicion
            rechazada se puede usar en un trigger nuevo o aprobado. Una condicion que usa un trigger solo se rechaza
            despues de rechazar el trigger.
          </li>
          <li>
            Editar un trigger pendiente desde <a href="#/triggers">Triggers</a> no aplica: ese listado solo muestra los
            activos. Si hay que corregirlo, apruebalo y editalo despues, o rechazalo.
          </li>
          <li>
            En <a href="#/agentes/propuestas">Propuestas de agentes</a> la empresa de agentes propone lo que no es una
            tesis: un asset nuevo, ajustar o retirar una condicion, un callback o una feature, con su motivo, evidencia y
            detalle. Las de tipo feature explican que cambia, para que sirve y que hay que hacer despues de aprobarlas.
            Tambien se aprueban o se rechazan con motivo, pero <strong>aprobar solo cambia el estado</strong>: no
            se crea ni se modifica nada; implementarla (estado <em>Implementada</em>) sigue siendo manual.
          </li>
        </ul>
      </Section>

      <Section id="ayuda-problemas" title="Problemas frecuentes">
        <dl className="help-faq">
          <dt>La alerta llega pero no aparece una oportunidad nueva</dt>
          <dd>
            El trigger ya tiene una oportunidad En Curso o Activa: C-TRD devuelve esa. Si el error es "El trigger enviado
            no existe", el trigger se edito y la alerta sigue usando el id viejo. Si la oportunidad se creo pero no se
            ve, revisa la <SectionLink id="ayuda-visibilidad">visibilidad</SectionLink> del trigger y con que usuario
            iniciaste sesion.
          </dd>
          <dt>La alerta responde "El trigger esta pendiente de aprobacion", "pendiente del agente financiero" o "no fue aprobado"</dt>
          <dd>
            El trigger lo creo un agente. Apruebalo en <a href="#/agentes/revision">Revision de agentes</a>; uno rechazado
            no vuelve a recibir alertas.
          </dd>
          <dt>La oportunidad no pasa a Activa</dt>
          <dd>
            Revisa en <a href="#/condiciones">Condiciones</a> el estado y la ultima evaluacion de cada una. Si la API
            falla, el estado no cambia. Si vencio la ventana, queda Expirada aunque luego se cumplan.
          </dd>
          <dt>La oportunidad Activa no tiene precio de activacion, o la Finalizada no tiene precio de cierre</dt>
          <dd>
            No se pudo consultar el precio de mercado del asset en ese ciclo; la activacion o el cierre no se bloquean por
            eso.
          </dd>
          <dt>La alerta de cancelacion es rechazada</dt>
          <dd>
            "La razon de cancelacion enviada no existe": el <code>idCancel</code> no es una de las razones de{' '}
            <SectionLink id="ayuda-cancelar">Cancelar</SectionLink>. "El trigger no tiene una oportunidad en curso o
            activa para cancelar": ya se cerro (vencio o se cancelo antes) o la alerta usa el id de una version vieja del
            trigger.
          </dd>
          <dt>TradingView dispara la alerta pero C-TRD no recibe nada</dt>
          <dd>
            Revisa la columna <em>Webhook status</em> del registro de alertas. La URL tiene que ser la publica del entorno
            (https, puerto 80 o 443; <code>localhost</code> no sirve), la cuenta necesita un plan con webhooks y 2FA
            activado, y el mensaje tiene que ser JSON valido (cuidado con comillas y comas al editarlo a mano).
          </dd>
          <dt>La condicion de Google Trends no cambia</dt>
          <dd>
            Lee el ultimo CSV subido para el asset. Sube uno nuevo en <a href="#/google-trends">Google Trends</a> para
            actualizar la serie.
          </dd>
          <dt>Codigos de seguimiento</dt>
          <dd>
            Cada error muestra un codigo. Los que empiezan con <code>F</code> son del frontend (red, tiempo de espera…);
            el resto viene de C-TRD y sirve para buscar el origen en sus logs.
          </dd>
        </dl>
      </Section>

      <Section id="ayuda-enlaces" title="Enlaces utiles y glosario">
        <LinksGuide />
      </Section>
    </>
  );
}
