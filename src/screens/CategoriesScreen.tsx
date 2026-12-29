import React, {useCallback, useState} from 'react';
import {Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import type {Category} from '../types';
import {createCategory, deleteCategory, getCategories} from '../db/database';
import {colors} from '../utils/theme';

const PALETTE = ['#4F8EF7', '#F76E6E', '#4FCB8B', '#F7B84F', '#B388F5', '#4FD3E0'];

export default function CategoriesScreen() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [name, setName] = useState('');
  const [color, setColor] = useState(PALETTE[0]);

  const load = useCallback(async () => {
    setCategories(await getCategories());
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const handleAdd = async () => {
    if (!name.trim()) {
      return;
    }
    try {
      await createCategory(name.trim(), color);
      setName('');
      load();
    } catch {
      Alert.alert('Could not add category', 'A category with that name may already exist.');
    }
  };

  const handleDelete = (category: Category) => {
    Alert.alert('Delete category', `Delete "${category.name}"? Tasks keep their data but lose this category.`, [
      {text: 'Cancel', style: 'cancel'},
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteCategory(category.id);
          load();
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <View style={styles.form}>
        <TextInput
          style={styles.input}
          placeholder="New category name"
          placeholderTextColor={colors.textMuted}
          value={name}
          onChangeText={setName}
        />
        <View style={styles.paletteRow}>
          {PALETTE.map(c => (
            <Pressable
              key={c}
              style={[styles.swatch, {backgroundColor: c}, color === c && styles.swatchActive]}
              onPress={() => setColor(c)}
            />
          ))}
        </View>
        <Pressable style={styles.addButton} onPress={handleAdd}>
          <Text style={styles.addButtonText}>Add category</Text>
        </Pressable>
      </View>

      <FlatList
        data={categories}
        keyExtractor={item => String(item.id)}
        contentContainerStyle={styles.listContent}
        renderItem={({item}) => (
          <View style={styles.row}>
            <View style={[styles.dot, {backgroundColor: item.color}]} />
            <Text style={styles.rowText}>{item.name}</Text>
            <Pressable onPress={() => handleDelete(item)} hitSlop={10}>
              <Text style={styles.deleteText}>Delete</Text>
            </Pressable>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  form: {
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  input: {
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.text,
    fontSize: 15,
  },
  paletteRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  swatch: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  swatchActive: {
    borderWidth: 3,
    borderColor: colors.text,
  },
  addButton: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 14,
  },
  addButtonText: {
    color: colors.onPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  listContent: {
    padding: 20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 8,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    marginRight: 12,
  },
  rowText: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
    fontWeight: '500',
  },
  deleteText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '600',
  },
});
