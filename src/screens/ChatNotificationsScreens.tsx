import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Button, Icon, Note, PageHeader, Tag } from "../components/ui";
import {
  ApiError,
  authApi,
  type ConversacionResumenResponse,
  type CursorMensajesResponse,
  type MensajeItemResponse,
  type NotificacionResponse,
} from "../services/authApi";
import {
  getAccountIdFromToken,
  isAdminToken,
  isSameAccountId,
  sessionStorage,
} from "../services/sessionStorage";
import {
  getPushDiagnostics,
  registerDevicePushToken,
  subscribePushDiagnostics,
  type PushDiagnostics,
} from "../services/pushNotifications";
import { colors, fonts } from "../theme/tokens";
import { RootStackParamList } from "../../App";

function formatTimestampShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const mins = String(date.getMinutes()).padStart(2, "0");
  return `${day}/${month} · ${hours}:${mins}`;
}

function mergeMessagesChronologically(
  older: MensajeItemResponse[],
  existing: MensajeItemResponse[]
): MensajeItemResponse[] {
  const seen = new Set<string>();
  const combined: MensajeItemResponse[] = [];
  for (const item of [...older, ...existing]) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      combined.push(item);
    }
  }
  return combined.sort(
    (a, b) => new Date(a.enviadoEn).getTime() - new Date(b.enviadoEn).getTime()
  );
}

const INVITE_COMMON_WORDS = new Set([
  "UNIHOMES",
  "UNIRMEYA",
  "HABITACI",
  "DEPARTAM",
  "RESIDENC",
  "ESTUDIAN",
  "ARRENDAD",
  "MENSUALE",
  "VIGENCIA",
]);

/**
 * Detecta un código de invitación real dentro del texto de un mensaje de chat.
 * Soporta códigos oficiales del backend (8 caracteres del alfabeto sin 0/O/1/I/L)
 * y códigos con prefijo UH (ej. UH302-2026) cuando existe contexto de invitación.
 */
export function extractInviteCodeFromMessage(text: string): string | null {
  if (!text) return null;

  const templateMatch = text.match(
    /en\s+UniHome:\s*([23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}|UH[A-Z0-9-]{4,12})\b/i
  );
  if (templateMatch?.[1]) {
    return templateMatch[1].toUpperCase();
  }

  if (!/(c[oó]digo|invitaci[oó]n|vincularte|unirme)/i.test(text)) {
    return null;
  }

  const demoMatch = text.match(/\b(UH[A-Z0-9]{2,6}-[A-Z0-9]{2,6})\b/i);
  if (demoMatch?.[1]) {
    return demoMatch[1].toUpperCase();
  }

  const tokens = text.match(/\b[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}\b/g);
  if (!tokens) return null;
  for (const token of tokens) {
    if (!INVITE_COMMON_WORDS.has(token)) {
      return token;
    }
  }
  return null;
}

export interface PaymentNoticeMatch {
  periodo: string;
  montoLabel?: string;
}

export function extractPaymentNoticeFromMessage(
  text: string | null | undefined
): PaymentNoticeMatch | null {
  if (!text) return null;
  const hasPaymentIntent =
    /(?:ya\s+realic[eé]\s+el\s+pago|aviso\s+de\s+pago|realic[eé]\s+mi\s+pago|comprobante\s+de\s+pago)/i.test(
      text
    );
  if (!hasPaymentIntent) return null;

  const periodMatch = text.match(/\b(20\d{2}-(?:0[1-9]|1[0-2]))\b/);
  if (!periodMatch?.[1]) return null;

  const amountMatch = text.match(/(\$[\d,]+(?:\.\d{1,2})?\s*MXN)/i);
  return {
    periodo: periodMatch[1],
    montoLabel: amountMatch?.[1],
  };
}

type ChatThreadProps = NativeStackScreenProps<RootStackParamList, "ChatThread">;

/**
 * Pantalla de conversación 1 a 1 conectada a:
 * - GET /api/v1/conversaciones/{conversationId}/mensajes (paginación por cursor)
 * - POST /api/v1/conversaciones/{conversationId}/mensajes (envío con control 429)
 */
/**
 * Entrada suave (fade + slide up 120 ms) para burbujas de mensaje en Chat.
 */
function AnimatedChatBubble({
  isMine,
  animate = false,
  children,
}: {
  isMine: boolean;
  animate?: boolean;
  children: React.ReactNode;
}) {
  const [opacity] = useState(() => new Animated.Value(animate ? 0 : 1));
  const [translateY] = useState(() => new Animated.Value(animate ? 8 : 0));

  useEffect(() => {
    if (!animate) return;
    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 120,
        useNativeDriver: false,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 120,
        useNativeDriver: false,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [animate, opacity, translateY]);

  return (
    <Animated.View
      style={[
        styles.bubbleRow,
        isMine ? styles.bubbleRowMine : styles.bubbleRowOther,
        { opacity, transform: [{ translateY }] },
      ]}
    >
      {children}
    </Animated.View>
  );
}

export const ChatThreadScreen: React.FC<ChatThreadProps> = ({ navigation, route }) => {
  const {
    conversationId,
    otherName,
    unitTitle,
    otherAccountId,
    unitId,
    initialDraft,
  } = route.params;

  const tokenAccountId = getAccountIdFromToken(sessionStorage.getAccessToken());
  const [messages, setMessages] = useState<MensajeItemResponse[]>([]);
  const [animatedMsgIds, setAnimatedMsgIds] = useState<Record<string, true>>({});
  const [cursor, setCursor] = useState<CursorMensajesResponse | null>(null);
  const [serverAviso, setServerAviso] = useState<string | null>(null);
  const [myAccountId, setMyAccountId] = useState<string | null>(tokenAccountId);
  const myAccountIdRef = useRef<string | null>(tokenAccountId);

  useEffect(() => {
    myAccountIdRef.current = myAccountId;
  }, [myAccountId]);

  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [draft, setDraft] = useState(initialDraft ?? "");
  useEffect(() => {
    if (!initialDraft) return;
    const timer = setTimeout(() => {
      setDraft(initialDraft);
    }, 0);
    return () => clearTimeout(timer);
  }, [initialDraft]);
  const [sending, setSending] = useState(false);
  const [rateLimitNotice, setRateLimitNotice] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [linkedUnitIds, setLinkedUnitIds] = useState<string[]>(() =>
    typeof sessionStorage.getLinkedUnitIdsSync === "function"
      ? sessionStorage.getLinkedUnitIdsSync()
      : []
  );
  const [ownedUnitIds, setOwnedUnitIds] = useState<string[]>([]);

  useEffect(() => {
    if (!unitId) return;
    let active = true;
    const now = new Date();
    const currentPeriodo = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const storedPromise =
      typeof sessionStorage.getLinkedUnitIds === "function"
        ? sessionStorage.getLinkedUnitIds()
        : Promise.resolve([] as string[]);
    const summaryPromise =
      typeof authApi.obtenerMiResumenRenta === "function"
        ? Promise.resolve(authApi.obtenerMiResumenRenta(currentPeriodo)).catch(
            () => null
          )
        : Promise.resolve(null);
    const propsPromise =
      typeof authApi.listarMisPropiedades === "function"
        ? Promise.resolve(authApi.listarMisPropiedades()).catch(() => [])
        : Promise.resolve([]);

    Promise.all([storedPromise, summaryPromise, propsPromise]).then(
      ([storedIds, summaryRes, propsList]) => {
        if (!active) return;
        const fromSummary = Array.isArray(summaryRes?.comoInquilino)
          ? summaryRes.comoInquilino.map((i) => i.unitId)
          : [];
        for (const id of fromSummary) {
          sessionStorage.addLinkedUnitId?.(id);
        }
        setLinkedUnitIds((prev) =>
          Array.from(new Set([...prev, ...storedIds, ...fromSummary]))
        );
        const owned = Array.isArray(propsList)
          ? propsList.flatMap((p) => p.habitaciones.map((h) => h.id))
          : [];
        setOwnedUnitIds(owned);
      }
    );
    return () => {
      active = false;
    };
  }, [unitId]);

  const handleCopyInviteFromBubble = async (msgId: string, code: string) => {
    try {
      await Clipboard.setStringAsync(code);
    } catch {
      // Continuar con confirmación visual en entorno sin portapapeles nativo
    }
    setCopiedMsgId(msgId);
  };

  const syncConversationReadState = useCallback(
    (sorted: MensajeItemResponse[]) => {
      const lastMsg = sorted.length > 0 ? sorted[sorted.length - 1] : undefined;
      const currentAccountId =
        myAccountIdRef.current ||
        getAccountIdFromToken(sessionStorage.getAccessToken());
      if (
        lastMsg &&
        (isSameAccountId(lastMsg.remitenteAccountId, currentAccountId) ||
          (Boolean(otherAccountId) &&
            !isSameAccountId(lastMsg.remitenteAccountId, otherAccountId)))
      ) {
        sessionStorage.markOwnLastMessage(
          conversationId,
          lastMsg.texto,
          lastMsg.enviadoEn
        );
      }
      void sessionStorage.markConversationRead(
        conversationId,
        lastMsg?.enviadoEn,
        lastMsg?.texto
      );
    },
    [conversationId, otherAccountId]
  );

  const loadInitialMessages = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMsg(null);
      try {
        const page = await authApi.listarMensajesConversacion(conversationId, {
          limite: 30,
        });
        const sorted = mergeMessagesChronologically(page.mensajes ?? [], []);
        setMessages(sorted);
        setCursor(page.siguienteCursor ?? null);
        setServerAviso(page.aviso || null);
        syncConversationReadState(sorted);
      } catch (err) {
        if (err instanceof ApiError) {
          setErrorMsg(err.detail || err.message);
        } else {
          setErrorMsg("No pudimos cargar los mensajes de esta conversación.");
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [conversationId, syncConversationReadState]
  );

  useEffect(() => {
    let active = true;
    authApi
      .listarMensajesConversacion(conversationId, { limite: 30 })
      .then((page) => {
        if (!active) return;
        const sorted = mergeMessagesChronologically(page.mensajes ?? [], []);
        setMessages(sorted);
        setCursor(page.siguienteCursor ?? null);
        setServerAviso(page.aviso || null);
        syncConversationReadState(sorted);
        setErrorMsg(null);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) {
          setErrorMsg(err.detail || err.message);
        } else {
          setErrorMsg("No pudimos cargar los mensajes de esta conversación.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [conversationId, syncConversationReadState]);

  const handleLoadOlder = async () => {
    if (!cursor || loadingOlder) {
      return;
    }
    setLoadingOlder(true);
    setErrorMsg(null);
    try {
      const page = await authApi.listarMensajesConversacion(conversationId, {
        antes: cursor.fecha,
        antesId: cursor.mensajeId,
        limite: 30,
      });
      setMessages((prev) => mergeMessagesChronologically(page.mensajes ?? [], prev));
      setCursor(page.siguienteCursor ?? null);
      if (page.aviso) {
        setServerAviso(page.aviso);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No pudimos cargar mensajes anteriores.");
      }
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleSend = async () => {
    const trimmed = draft.trim();
    if (!trimmed || sending) {
      return;
    }
    setSending(true);
    setRateLimitNotice(null);
    setSendError(null);
    try {
      const sent = await authApi.enviarMensajeConversacion(conversationId, trimmed);
      setMyAccountId(sent.remitenteAccountId);
      sessionStorage.markOwnLastMessage(conversationId, sent.texto, sent.enviadoEn);
      void sessionStorage.markConversationRead(conversationId, sent.enviadoEn, sent.texto);
      setAnimatedMsgIds((prev) => ({ ...prev, [sent.id]: true }));
      setMessages((prev) =>
        mergeMessagesChronologically(prev, [
          {
            id: sent.id,
            conversacionId: sent.conversacionId,
            remitenteAccountId: sent.remitenteAccountId,
            texto: sent.texto,
            enviadoEn: sent.enviadoEn,
          },
        ])
      );
      if (sent.aviso) {
        setServerAviso(sent.aviso);
      }
      setDraft("");
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setRateLimitNotice(
          err.detail ||
            err.message ||
            "Enviaste demasiados mensajes seguidos. Espera un momento antes de volver a intentar."
        );
      } else if (err instanceof ApiError) {
        setSendError(err.detail || err.message);
      } else {
        setSendError("No se pudo enviar tu mensaje. Inténtalo de nuevo.");
      }
    } finally {
      setSending(false);
    }
  };

  const canSend = draft.trim().length > 0 && !sending;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <PageHeader
        title={otherName || "Conversación"}
        subtitle={unitId || unitTitle ? undefined : "Chat directo en UniHome"}
        onBack={() => navigation.goBack()}
        showBrandBar={false}
      />

      {unitId || unitTitle ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            unitId ? `Ver unidad ${unitTitle || ""}`.trim() : undefined
          }
          disabled={!unitId}
          onPress={() => {
            if (unitId) {
              navigation.navigate("ListingDetail", { unitId });
            }
          }}
          style={({ pressed }) => [
            styles.unitContextBar,
            pressed && unitId ? styles.unitContextBarPressed : null,
          ]}
        >
          <Icon name="building" size={14} color={colors.coralDark} />
          <Text style={styles.unitContextTitle} numberOfLines={1}>
            {unitTitle || "Espacio UniHome"}
          </Text>
          {unitId ? (
            <View style={styles.unitContextAction}>
              <Text style={styles.unitContextActionText}>Ver unidad</Text>
              <Icon name="chevRight" size={14} color={colors.coralDark} />
            </View>
          ) : null}
        </Pressable>
      ) : null}

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.chatBody}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadInitialMessages(true)}
            tintColor={colors.coral}
          />
        }
      >
        {serverAviso ? (
          <View style={styles.mb12}>
            <Note tone="slate">{serverAviso}</Note>
          </View>
        ) : null}

        {errorMsg ? (
          <View style={styles.mb12}>
            <Note tone="danger" title="Error al cargar mensajes">
              {errorMsg}
            </Note>
          </View>
        ) : null}

        {cursor ? (
          <View style={styles.loadOlderWrap}>
            <Button
              variant="secondary"
              size="sm"
              full={false}
              loading={loadingOlder}
              disabled={loadingOlder}
              onPress={handleLoadOlder}
            >
              Cargar mensajes anteriores
            </Button>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={colors.coral} />
            <Text style={styles.loadingText}>Cargando conversación...</Text>
          </View>
        ) : messages.length === 0 ? (
          <View style={styles.emptyCard}>
            <Icon name="chat" size={28} color={colors.coralDark} />
            <Text style={styles.emptyTitle}>Inicia la conversación</Text>
            <Text style={styles.emptySub}>
              Aún no hay mensajes en este chat. Pregunta por disponibilidad, reglas o agenda una visita.
            </Text>
          </View>
        ) : (
          <View style={styles.messagesList}>
            {messages.map((msg) => {
              const effectiveMyId =
                myAccountId || getAccountIdFromToken(sessionStorage.getAccessToken());
              const isMine = effectiveMyId
                ? isSameAccountId(msg.remitenteAccountId, effectiveMyId)
                : otherAccountId
                ? !isSameAccountId(msg.remitenteAccountId, otherAccountId)
                : false;
              const inviteCode = extractInviteCodeFromMessage(msg.texto);
              const paymentNotice =
                !isMine && unitId && ownedUnitIds.includes(unitId)
                  ? extractPaymentNoticeFromMessage(msg.texto)
                  : null;
              const isCopied = copiedMsgId === msg.id;

              return (
                <AnimatedChatBubble
                  key={msg.id}
                  isMine={isMine}
                  animate={Boolean(animatedMsgIds[msg.id])}
                >
                  <View
                    style={[
                      styles.bubble,
                      isMine ? styles.bubbleMine : styles.bubbleOther,
                    ]}
                  >
                    <Text
                      style={[
                        styles.bubbleText,
                        isMine ? styles.bubbleTextMine : styles.bubbleTextOther,
                      ]}
                    >
                      {msg.texto}
                    </Text>

                    {inviteCode ? (
                      <View
                        style={[
                          styles.inviteBubbleBox,
                          isMine
                            ? styles.inviteBubbleBoxMine
                            : styles.inviteBubbleBoxOther,
                        ]}
                      >
                        <View style={styles.inviteCodeRow}>
                          <Icon
                            name="key"
                            size={14}
                            color={isMine ? colors.white : colors.coralDark}
                          />
                          <Text
                            selectable
                            style={[
                              styles.inviteBubbleCode,
                              isMine
                                ? styles.inviteBubbleCodeMine
                                : styles.inviteBubbleCodeOther,
                            ]}
                          >
                            {inviteCode}
                          </Text>
                        </View>
                        <View style={styles.inviteActionsRow}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Copiar código ${inviteCode}`}
                            onPress={() =>
                              void handleCopyInviteFromBubble(msg.id, inviteCode)
                            }
                            style={[
                              styles.inviteActionChip,
                              isMine
                                ? styles.inviteActionChipMine
                                : styles.inviteActionChipOther,
                            ]}
                          >
                            <Icon
                              name={isCopied ? "check" : "file"}
                              size={13}
                              color={isMine ? colors.coralDark : colors.white}
                            />
                            <Text
                              style={[
                                styles.inviteActionChipText,
                                isMine
                                  ? styles.inviteActionChipTextMine
                                  : styles.inviteActionChipTextOther,
                              ]}
                            >
                              {isCopied ? "¡Copiado!" : "Copiar código"}
                            </Text>
                          </Pressable>

                          {!isMine ? (
                            unitId && linkedUnitIds.includes(unitId) ? (
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Ya vinculado, ver mi renta"
                                onPress={() =>
                                  navigation.navigate("MyRent", {
                                    unitId,
                                    title: unitTitle,
                                  })
                                }
                                style={styles.inviteLinkedChip}
                              >
                                <Icon
                                  name="check"
                                  size={13}
                                  color={colors.mintDark}
                                />
                                <Text style={styles.inviteLinkedChipText}>
                                  Ya vinculado · Ver mi renta
                                </Text>
                              </Pressable>
                            ) : (
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Ir a vincularme con este código"
                                onPress={() =>
                                  navigation.navigate("JoinUnit", {
                                    initialCode: inviteCode,
                                  })
                                }
                                style={styles.inviteJoinChip}
                              >
                                <Text style={styles.inviteJoinChipText}>
                                  Ir a vincularme
                                </Text>
                                <Icon
                                  name="arrowRight"
                                  size={13}
                                  color={colors.coralDark}
                                />
                              </Pressable>
                            )
                          ) : null}
                        </View>
                      </View>
                    ) : null}

                    {paymentNotice && unitId ? (
                      <View
                        style={[
                          styles.inviteBubbleBox,
                          styles.inviteBubbleBoxOther,
                        ]}
                      >
                        <View style={styles.inviteCodeRow}>
                          <Icon
                            name="wallet"
                            size={14}
                            color={colors.coralDark}
                          />
                          <Text style={styles.paymentNoticeLabel}>
                            Aviso de pago · {paymentNotice.periodo}
                            {paymentNotice.montoLabel
                              ? ` · ${paymentNotice.montoLabel}`
                              : ""}
                          </Text>
                        </View>
                        <View style={styles.inviteActionsRow}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Ir a registrar pago ${paymentNotice.periodo}`}
                            onPress={() =>
                              navigation.navigate("RentControl", {
                                unitId,
                                periodo: paymentNotice.periodo,
                                title: unitTitle,
                              })
                            }
                            style={[
                              styles.inviteActionChip,
                              styles.inviteActionChipOther,
                            ]}
                          >
                            <Icon name="check" size={13} color={colors.white} />
                            <Text
                              style={[
                                styles.inviteActionChipText,
                                styles.inviteActionChipTextOther,
                              ]}
                            >
                              Ir a registrar pago ({paymentNotice.periodo})
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : null}

                    <Text
                      style={[
                        styles.bubbleTime,
                        isMine ? styles.bubbleTimeMine : styles.bubbleTimeOther,
                      ]}
                    >
                      {formatTimestampShort(msg.enviadoEn)}
                    </Text>
                  </View>
                </AnimatedChatBubble>
              );
            })}
          </View>
        )}
      </ScrollView>

      {rateLimitNotice ? (
        <View style={styles.composerAlertWrap}>
          <Note tone="gold" title="Límite temporal de envíos (429)">
            {rateLimitNotice}
          </Note>
        </View>
      ) : null}

      {sendError ? (
        <View style={styles.composerAlertWrap}>
          <Note tone="danger">{sendError}</Note>
        </View>
      ) : null}

      <View style={styles.composerBar}>
        <TextInput
          value={draft}
          onChangeText={(value) => {
            setDraft(value);
            if (sendError) setSendError(null);
            if (rateLimitNotice) setRateLimitNotice(null);
          }}
          placeholder="Escribe un mensaje..."
          placeholderTextColor={colors.slate400}
          style={styles.composerInput}
          multiline
          maxLength={1000}
          editable={!sending}
          accessibilityLabel="Escribir mensaje"
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Enviar mensaje"
          disabled={!canSend}
          onPress={handleSend}
          style={({ pressed }) => [
            styles.sendBtn,
            !canSend ? styles.sendBtnDisabled : null,
            pressed && canSend ? styles.sendBtnPressed : null,
          ]}
        >
          {sending ? (
            <ActivityIndicator size="small" color={colors.white} />
          ) : (
            <Icon name="arrowRight" size={18} color={colors.white} />
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
};

type NotificationsProps = NativeStackScreenProps<RootStackParamList, "Notifications">;

/**
 * Pantalla de Notificaciones conectada a:
 * - GET /api/v1/notificaciones
 */
function resolveNotificationMeta(notif: NotificacionResponse): {
  label: string;
  tone: "mint" | "gold" | "coral" | "slate";
} {
  const text = notif.mensaje.toLowerCase();
  if (/(mensaje|chat|conversaci[oó]n|escribi[oó])/.test(text)) {
    return { label: "Mensaje", tone: "mint" };
  }
  if (/(visita|cita|agend[oó]|recorrido)/.test(text)) {
    return { label: "Visita", tone: "mint" };
  }
  if (/(reparaci[oó]n|reporte|falla|mantenimiento|atendido)/.test(text)) {
    return { label: "Reparación", tone: "coral" };
  }
  if (notif.periodo || /(renta|pago|cuota|abono|saldo|corte)/.test(text)) {
    return { label: "Renta", tone: "gold" };
  }
  if (/(verificaci[oó]n|expediente|ine|comprobante|dictamen)/.test(text)) {
    return { label: "Verificación", tone: "gold" };
  }
  if (/(publicaci[oó]n|espacio|aprobada|rechazada)/.test(text)) {
    return { label: "Publicación", tone: "mint" };
  }
  return { label: `Aviso #${notif.tipo}`, tone: "slate" };
}

export const NotificationsScreen: React.FC<NotificationsProps> = ({ navigation }) => {
  const [items, setItems] = useState<NotificacionResponse[]>([]);
  const [ownedUnitIds, setOwnedUnitIds] = useState<string[]>([]);
  const [conversations, setConversations] = useState<ConversacionResumenResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const isDevMode = typeof __DEV__ !== "undefined" && __DEV__;
  const [pushDiag, setPushDiag] = useState<PushDiagnostics>(() => getPushDiagnostics());
  const [copiedPushToken, setCopiedPushToken] = useState(false);
  const isAdmin = isAdminToken(sessionStorage.getAccessToken());

  useEffect(() => {
    if (!isDevMode) return;
    return subscribePushDiagnostics((nextDiag) => {
      setPushDiag(nextDiag);
    });
  }, [isDevMode]);

  const handleCopyPushToken = async () => {
    if (!pushDiag.token) return;
    await Clipboard.setStringAsync(pushDiag.token);
    setCopiedPushToken(true);
    setTimeout(() => setCopiedPushToken(false), 2000);
  };

  const handleRetryPushRegister = async () => {
    await registerDevicePushToken();
    setPushDiag(getPushDiagnostics());
  };

  const loadNotifications = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMsg(null);
    try {
      const [data, propsList, convList] = await Promise.all([
        authApi.listarNotificaciones(),
        !isAdmin && typeof authApi.listarMisPropiedades === "function"
          ? Promise.resolve(authApi.listarMisPropiedades()).catch(() => [])
          : Promise.resolve([]),
        !isAdmin && typeof authApi.listarConversaciones === "function"
          ? Promise.resolve(authApi.listarConversaciones()).catch(() => [])
          : Promise.resolve([]),
      ]);
      const safe = Array.isArray(data) ? data : [];
      setItems(safe);
      setOwnedUnitIds(
        Array.isArray(propsList)
          ? propsList.flatMap((p) => p.habitaciones.map((h) => h.id))
          : []
      );
      setConversations(Array.isArray(convList) ? convList : []);
      const maxCreatedTs = safe.reduce((acc, n) => {
        const ts = Date.parse(n.creadoEn);
        return Number.isNaN(ts) ? acc : Math.max(acc, ts);
      }, Date.now());
      void sessionStorage.markNotificationsSeen(maxCreatedTs);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.detail || err.message);
      } else {
        setErrorMsg("No pudimos consultar tus notificaciones en este momento.");
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    let active = true;
    Promise.all([
      authApi.listarNotificaciones(),
      !isAdmin && typeof authApi.listarMisPropiedades === "function"
        ? Promise.resolve(authApi.listarMisPropiedades()).catch(() => [])
        : Promise.resolve([]),
      !isAdmin && typeof authApi.listarConversaciones === "function"
        ? Promise.resolve(authApi.listarConversaciones()).catch(() => [])
        : Promise.resolve([]),
    ])
      .then(([data, propsList, convList]) => {
        if (!active) return;
        const safe = Array.isArray(data) ? data : [];
        setItems(safe);
        setOwnedUnitIds(
          Array.isArray(propsList)
            ? propsList.flatMap((p) => p.habitaciones.map((h) => h.id))
            : []
        );
        setConversations(Array.isArray(convList) ? convList : []);
        const maxCreatedTs = safe.reduce((acc, n) => {
          const ts = Date.parse(n.creadoEn);
          return Number.isNaN(ts) ? acc : Math.max(acc, ts);
        }, Date.now());
        void sessionStorage.markNotificationsSeen(maxCreatedTs);
        setErrorMsg(null);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError) {
          setErrorMsg(err.detail || err.message);
        } else {
          setErrorMsg("No pudimos consultar tus notificaciones en este momento.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const handlePressNotification = (notif: NotificacionResponse) => {
    const text = notif.mensaje.toLowerCase();
    const isOwner = Boolean(notif.unitId && ownedUnitIds.includes(notif.unitId));

    if (/(mensaje|chat|conversaci[oó]n|escribi[oó])/.test(text)) {
      const convMatch = notif.unitId
        ? conversations.find((c) => c.unidadId === notif.unitId)
        : conversations[0];
      if (convMatch) {
        navigation.navigate("ChatThread", {
          conversationId: convMatch.conversacionId,
          otherName: convMatch.otroNombreCompleto,
          unitTitle: `${convMatch.tipoUnidad} · $${convMatch.precioMensualPorLugarMxn}/mes`,
          otherAccountId: convMatch.otroAccountId,
          unitId: convMatch.unidadId,
        });
        return;
      }
      navigation.navigate("FirstEntry", {
        initialTab: "Mensajes",
        initialSegment: "chats",
      });
      return;
    }

    if (/(visita|cita|agend[oó]|recorrido)/.test(text)) {
      navigation.navigate("FirstEntry", {
        initialTab: "Mensajes",
        initialSegment: "visitas",
      });
      return;
    }

    if (/(reparaci[oó]n|reporte|falla|mantenimiento|atendido)/.test(text)) {
      if (notif.unitId) {
        navigation.navigate("UnitRepairs", {
          unitId: notif.unitId,
          canUpdateStatus: isOwner,
        });
        return;
      }
      if (ownedUnitIds.length > 0) {
        navigation.navigate("MyProperties");
        return;
      }
      navigation.navigate("FirstEntry", { initialTab: "Perfil" });
      return;
    }

    if (notif.periodo || /(renta|pago|cuota|abono|saldo|corte)/.test(text)) {
      if (notif.unitId) {
        if (isOwner) {
          navigation.navigate("RentControl", {
            unitId: notif.unitId,
            periodo: notif.periodo ?? undefined,
          });
        } else {
          navigation.navigate("MyRent", {
            unitId: notif.unitId,
            periodo: notif.periodo ?? undefined,
          });
        }
        return;
      }
      navigation.navigate("RentSummary", {
        isApprovedLandlord: ownedUnitIds.length > 0,
        isLinkedTenant: ownedUnitIds.length === 0,
      });
      return;
    }

    if (/(verificaci[oó]n|expediente|ine|comprobante|dictamen)/.test(text)) {
      if (isAdmin) {
        navigation.navigate("AdminVerificationList");
      } else {
        navigation.navigate("MyVerification");
      }
      return;
    }

    if (isAdmin) {
      navigation.navigate("AdminVerificationList");
      return;
    }
    if (notif.unitId && isOwner) {
      navigation.navigate("UnitManagement", { unitId: notif.unitId });
      return;
    }
    if (notif.unitId) {
      navigation.navigate("ListingDetail", { unitId: notif.unitId });
      return;
    }
    navigation.navigate("FirstEntry", { initialTab: "Explorar" });
  };

  return (
    <View style={styles.screen}>
      <PageHeader
        title="Notificaciones"
        subtitle="Avisos recientes de tus espacios, rentas y mensajes"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.notifBody}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadNotifications(true)}
            tintColor={colors.coral}
          />
        }
      >
        {errorMsg ? (
          <View style={styles.mb12}>
            <Note tone="danger" title="Error al cargar notificaciones">
              {errorMsg}
            </Note>
            <View style={{ marginTop: 10 }}>
              <Button
                variant="secondary"
                size="sm"
                full={false}
                onPress={() => void loadNotifications(false)}
              >
                Reintentar
              </Button>
            </View>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={colors.coral} />
            <Text style={styles.loadingText}>Cargando notificaciones...</Text>
          </View>
        ) : items.length === 0 ? (
          <View style={styles.emptyCard}>
            <Icon name="bell" size={28} color={colors.coralDark} />
            <Text style={styles.emptyTitle}>Sin notificaciones por ahora</Text>
            <Text style={styles.emptySub}>
              Aquí verás alertas importantes de tus conversaciones, periodos de renta y estado de tus espacios.
            </Text>
          </View>
        ) : (
          <View style={styles.notifList}>
            {items.map((notif) => {
              const meta = resolveNotificationMeta(notif);
              return (
                <Pressable
                  key={notif.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Abrir notificación: ${notif.mensaje}`}
                  onPress={() => handlePressNotification(notif)}
                  style={({ pressed }) => [
                    styles.notifCard,
                    pressed ? styles.notifCardPressed : null,
                  ]}
                >
                  <View style={styles.notifHeader}>
                    <Tag tone={meta.tone}>{meta.label}</Tag>
                    <View style={styles.notifHeaderRight}>
                      <Text style={styles.notifTime}>
                        {formatTimestampShort(notif.creadoEn)}
                      </Text>
                      <Icon name="chevRight" size={16} color={colors.slate400} />
                    </View>
                  </View>

                  <Text style={styles.notifMessage}>{notif.mensaje}</Text>

                  {notif.periodo ? (
                    <Text style={styles.notifMeta}>Periodo: {notif.periodo}</Text>
                  ) : null}

                  {notif.aviso ? (
                    <View style={styles.notifDisclaimerWrap}>
                      <Text style={styles.notifDisclaimer}>{notif.aviso}</Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        )}

        {isDevMode ? (
          <View style={styles.pushDiagCard}>
            <View style={styles.pushDiagHeader}>
              <Icon name="bell" size={14} color={colors.slate700} />
              <Text style={styles.pushDiagTitle}>Diagnóstico Push (DEV)</Text>
            </View>
            <Text style={styles.pushDiagLine}>
              Estado: {pushDiag.status}
              {pushDiag.httpStatus !== null ? ` · HTTP ${pushDiag.httpStatus}` : ""}
            </Text>
            <Text style={styles.pushDiagLine} selectable>
              Token: {pushDiag.token ?? "Sin token aún"}
            </Text>
            {pushDiag.error ? (
              <Text style={styles.pushDiagError} selectable>
                Detalle: {pushDiag.error}
              </Text>
            ) : null}
            <View style={styles.pushDiagActions}>
              {pushDiag.token ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Copiar ExpoPushToken"
                  onPress={() => void handleCopyPushToken()}
                  style={({ pressed }) => [
                    styles.pushDiagBtn,
                    pressed ? styles.notifCardPressed : null,
                  ]}
                >
                  {copiedPushToken ? (
                    <Icon name="check" size={13} color={colors.mintDark} />
                  ) : null}
                  <Text style={styles.pushDiagBtnText}>
                    {copiedPushToken ? "Token copiado" : "Copiar token"}
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Reintentar registro push"
                onPress={() => void handleRetryPushRegister()}
                style={({ pressed }) => [
                  styles.pushDiagBtn,
                  pressed ? styles.notifCardPressed : null,
                ]}
              >
                <Text style={styles.pushDiagBtnText}>Reintentar registro</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  flex: {
    flex: 1,
  },
  chatBody: {
    padding: 16,
    paddingBottom: 24,
  },
  notifBody: {
    padding: 16,
    paddingBottom: 32,
  },
  mb12: {
    marginBottom: 12,
  },
  loadOlderWrap: {
    alignItems: "center",
    marginBottom: 14,
  },
  loadingWrap: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
    gap: 10,
  },
  loadingText: {
    fontSize: 13.5,
    color: colors.slate600,
    fontFamily: fonts.sans,
  },
  emptyCard: {
    backgroundColor: colors.slate50,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 18,
    padding: 24,
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15.5,
    fontWeight: "700",
    color: colors.ink,
    textAlign: "center",
    fontFamily: fonts.display,
  },
  emptySub: {
    fontSize: 13,
    color: colors.slate600,
    textAlign: "center",
    lineHeight: 19,
  },
  messagesList: {
    gap: 10,
  },
  bubbleRow: {
    flexDirection: "row",
  },
  bubbleRowMine: {
    justifyContent: "flex-end",
  },
  bubbleRowOther: {
    justifyContent: "flex-start",
  },
  bubble: {
    maxWidth: "82%",
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 4,
  },
  bubbleMine: {
    backgroundColor: colors.coralDark,
    borderBottomRightRadius: 4,
  },
  bubbleOther: {
    backgroundColor: colors.slate100,
    borderBottomLeftRadius: 4,
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 20,
  },
  bubbleTextMine: {
    color: colors.white,
  },
  bubbleTextOther: {
    color: colors.ink,
  },
  bubbleTime: {
    fontSize: 11,
    alignSelf: "flex-end",
  },
  bubbleTimeMine: {
    color: colors.coralSoft,
  },
  bubbleTimeOther: {
    color: colors.slate500,
  },
  inviteBubbleBox: {
    marginTop: 6,
    marginBottom: 2,
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  inviteBubbleBoxMine: {
    backgroundColor: "rgba(255, 255, 255, 0.16)",
  },
  inviteBubbleBoxOther: {
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
  },
  inviteCodeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  inviteBubbleCode: {
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 1.8,
    fontFamily: fonts.display,
  },
  inviteBubbleCodeMine: {
    color: colors.white,
  },
  inviteBubbleCodeOther: {
    color: colors.ink,
  },
  inviteActionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  inviteActionChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
    minHeight: 34,
  },
  inviteActionChipMine: {
    backgroundColor: colors.white,
  },
  inviteActionChipOther: {
    backgroundColor: colors.coralDark,
  },
  inviteActionChipText: {
    fontSize: 12,
    fontWeight: "700",
  },
  inviteActionChipTextMine: {
    color: colors.coralDark,
  },
  inviteActionChipTextOther: {
    color: colors.white,
  },
  inviteJoinChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
    minHeight: 34,
    backgroundColor: colors.coralSoft,
  },
  inviteJoinChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.coralDark,
  },
  composerAlertWrap: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  composerBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.paper,
  },
  composerInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 110,
    borderWidth: 1,
    borderColor: colors.slate200,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.ink,
    backgroundColor: colors.slate50,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.coralDark,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnDisabled: {
    backgroundColor: colors.slate200,
  },
  sendBtnPressed: {
    opacity: 0.85,
  },
  notifList: {
    gap: 12,
  },
  notifCard: {
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 14,
    gap: 8,
  },
  notifCardPressed: {
    backgroundColor: colors.slate50,
  },
  notifHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  notifHeaderRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  notifTime: {
    fontSize: 12,
    color: colors.slate500,
  },
  notifMessage: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.ink,
    lineHeight: 20,
  },
  notifMeta: {
    fontSize: 12.5,
    color: colors.slate600,
    fontWeight: "500",
  },
  notifDisclaimerWrap: {
    backgroundColor: colors.slate50,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  notifDisclaimer: {
    fontSize: 12,
    color: colors.slate500,
    lineHeight: 17,
  },
  inviteLinkedChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
    minHeight: 34,
    backgroundColor: colors.mintSoft,
    borderWidth: 1,
    borderColor: "#c2e4dd",
  },
  inviteLinkedChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.mintDark,
  },
  paymentNoticeLabel: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.ink,
    flexShrink: 1,
  },
  pushDiagCard: {
    marginTop: 18,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.slate100,
    borderWidth: 1,
    borderColor: colors.slate200,
    gap: 4,
  },
  pushDiagHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 2,
  },
  pushDiagTitle: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.slate700,
  },
  pushDiagLine: {
    fontSize: 11.5,
    color: colors.slate600,
  },
  pushDiagError: {
    fontSize: 11.5,
    color: colors.coralDark,
  },
  pushDiagActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 6,
  },
  pushDiagBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.slate200,
  },
  pushDiagBtnText: {
    fontSize: 11.5,
    fontWeight: "600",
    color: colors.ink,
  },
  unitContextBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 7,
    backgroundColor: colors.coralSoft,
    borderBottomWidth: 1,
    borderBottomColor: "#f3d5d1",
  },
  unitContextBarPressed: {
    opacity: 0.8,
  },
  unitContextTitle: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.ink,
  },
  unitContextAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  unitContextActionText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.coralDark,
  },
});
