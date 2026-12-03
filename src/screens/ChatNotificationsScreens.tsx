import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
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
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Button, Icon, Note, PageHeader, Tag } from "../components/ui";
import {
  ApiError,
  authApi,
  type CursorMensajesResponse,
  type MensajeItemResponse,
  type NotificacionResponse,
} from "../services/authApi";
import { sessionStorage } from "../services/sessionStorage";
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

type ChatThreadProps = NativeStackScreenProps<RootStackParamList, "ChatThread">;

/**
 * Pantalla de conversación 1 a 1 conectada a:
 * - GET /api/v1/conversaciones/{conversationId}/mensajes (paginación por cursor)
 * - POST /api/v1/conversaciones/{conversationId}/mensajes (envío con control 429)
 */
export const ChatThreadScreen: React.FC<ChatThreadProps> = ({ navigation, route }) => {
  const { conversationId, otherName, unitTitle, otherAccountId } = route.params;

  const [messages, setMessages] = useState<MensajeItemResponse[]>([]);
  const [cursor, setCursor] = useState<CursorMensajesResponse | null>(null);
  const [serverAviso, setServerAviso] = useState<string | null>(null);
  const [myAccountId, setMyAccountId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [rateLimitNotice, setRateLimitNotice] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);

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
        const latestIso = sorted.length > 0 ? sorted[sorted.length - 1].enviadoEn : undefined;
        void sessionStorage.markConversationRead(conversationId, latestIso);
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
    [conversationId]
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
        const latestIso = sorted.length > 0 ? sorted[sorted.length - 1].enviadoEn : undefined;
        void sessionStorage.markConversationRead(conversationId, latestIso);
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
  }, [conversationId]);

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
      void sessionStorage.markConversationRead(conversationId, sent.enviadoEn);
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
        subtitle={unitTitle || "Chat directo en UniHome"}
        onBack={() => navigation.goBack()}
      />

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
              const isMine = myAccountId
                ? msg.remitenteAccountId === myAccountId
                : otherAccountId
                ? msg.remitenteAccountId !== otherAccountId
                : false;

              return (
                <View
                  key={msg.id}
                  style={[
                    styles.bubbleRow,
                    isMine ? styles.bubbleRowMine : styles.bubbleRowOther,
                  ]}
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
                    <Text
                      style={[
                        styles.bubbleTime,
                        isMine ? styles.bubbleTimeMine : styles.bubbleTimeOther,
                      ]}
                    >
                      {formatTimestampShort(msg.enviadoEn)}
                    </Text>
                  </View>
                </View>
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
export const NotificationsScreen: React.FC<NotificationsProps> = ({ navigation }) => {
  const [items, setItems] = useState<NotificacionResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadNotifications = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMsg(null);
    try {
      const data = await authApi.listarNotificaciones();
      setItems(Array.isArray(data) ? data : []);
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
  }, []);

  useEffect(() => {
    let active = true;
    authApi
      .listarNotificaciones()
      .then((data) => {
        if (!active) return;
        setItems(Array.isArray(data) ? data : []);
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
  }, []);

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
            {items.map((notif) => (
              <View key={notif.id} style={styles.notifCard}>
                <View style={styles.notifHeader}>
                  <Tag tone="mint">Aviso #{notif.tipo}</Tag>
                  <Text style={styles.notifTime}>
                    {formatTimestampShort(notif.creadoEn)}
                  </Text>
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
              </View>
            ))}
          </View>
        )}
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
  notifHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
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
});
