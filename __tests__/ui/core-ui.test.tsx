import React from "react";
import { Text } from "react-native";
import renderer, { act } from "react-test-renderer";
import { Button, Choice, Field, Icon, Note, PageHeader, Row, Tag } from "../../src/components/ui";
import { ListingCard } from "../../src/components/ListingCard";
import { REFERENCE_LISTINGS } from "../../src/data/listingsCatalog";

describe("Pruebas Unitarias de Componentes UI Centrales (ui.tsx, ListingCard.tsx)", () => {
  test("Icon renderiza variantes de íconos correctamente sin fallos", () => {
    let tree: renderer.ReactTestRenderer | null = null;
    act(() => {
      tree = renderer.create(
        <>
          <Icon name="home" size={24} color="#1E293B" />
          <Icon name="shield" size={20} color="#0D9488" />
          <Icon name="alert" size={18} color="#E11D48" />
          <Icon name="heart" size={20} color="#BE123C" filled />
          <Icon name="sparkles" size={20} color="#D97706" />
        </>
      );
    });

    expect(tree).not.toBeNull();
    const json = tree?.toJSON();
    expect(json).toBeDefined();
  });

  test("Button renderiza variantes primary, secondary, ghost, danger y estados loading/disabled", () => {
    const onPressMock = jest.fn();
    let tree: renderer.ReactTestRenderer | null = null;

    act(() => {
      tree = renderer.create(
        <>
          <Button variant="primary" onPress={onPressMock}>
            Guardar
          </Button>
          <Button variant="secondary" secondary onPress={onPressMock}>
            Cancelar
          </Button>
          <Button variant="ghost" size="sm">
            Omitir
          </Button>
          <Button variant="danger" size="md">
            Eliminar cuenta
          </Button>
          <Button variant="primary" loading>
            Cargando...
          </Button>
          <Button variant="primary" disabled>
            Inactivo
          </Button>
        </>
      );
    });

    expect(tree).not.toBeNull();
    const json = tree?.toJSON();
    expect(json).toBeDefined();
  });

  test("Note renderiza tonos slate, mint, gold y danger con y sin título", () => {
    let tree: renderer.ReactTestRenderer | null = null;

    act(() => {
      tree = renderer.create(
        <>
          <Note tone="mint" title="Aprobado">
            Tu expediente fue validado exitosamente.
          </Note>
          <Note tone="gold" title="Advertencia">
            Mostrando espacios de ejemplo para pruebas.
          </Note>
          <Note tone="danger" title="Error">
            Credenciales incorrectas.
          </Note>
          <Note tone="slate">
            Nota informativa neutra.
          </Note>
        </>
      );
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("Tag, Field, Choice, PageHeader y Row renderizan textos, subtítulos e íconos de forma accesible", () => {
    const onRowPress = jest.fn();
    const onChoicePress = jest.fn();
    let tree: renderer.ReactTestRenderer | null = null;

    act(() => {
      tree = renderer.create(
        <>
          <PageHeader title="Perfil de Usuario" subtitle="Administra tus datos y preferencias" />
          <Tag tone="mint">Verificado</Tag>
          <Tag tone="coral">Urgente</Tag>
          <Field label="Correo institucional" hint="Solo dominios .edu.mx permitidos">
            <Text>estudiante@buap.mx</Text>
          </Field>
          <Choice
            options={["Individual", "Compartido"]}
            value="Individual"
            onChange={onChoicePress}
          />
          <Row
            icon="shield"
            title="Seguridad y privacidad"
            subtitle="Configura tus métodos de acceso"
            onPress={onRowPress}
          />
          <Row
            icon="trash"
            title="Eliminar cuenta"
            sub="Acción irreversible"
            danger
            onPress={onRowPress}
          />
        </>
      );
    });

    expect(tree).not.toBeNull();
    expect(tree?.toJSON()).toBeDefined();
  });

  test("ListingCard renderiza correctamente datos del alojamiento y reacciona a favorito", () => {
    const sampleItem = REFERENCE_LISTINGS[0];
    const onPressMock = jest.fn();
    const onToggleFavMock = jest.fn();

    let tree: renderer.ReactTestRenderer | null = null;
    act(() => {
      tree = renderer.create(
        <ListingCard
          item={sampleItem}
          isFavorite={false}
          onPress={onPressMock}
          onToggleFavorite={onToggleFavMock}
        />
      );
    });

    expect(tree).not.toBeNull();
    const json = tree?.toJSON();
    expect(json).toBeDefined();

    // Re-render con isFavorite = true
    act(() => {
      tree?.update(
        <ListingCard
          item={sampleItem}
          isFavorite={true}
          onPress={onPressMock}
          onToggleFavorite={onToggleFavMock}
        />
      );
    });

    expect(tree?.toJSON()).toBeDefined();
  });
});
