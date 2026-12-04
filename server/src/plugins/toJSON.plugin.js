/**
 * Shared Mongoose toJSON plugin (Model.md §1).
 * - Maps `_id` -> `id` (string)
 * - Strips `_id` and `__v`
 * - Strips any schema path marked `private: true`
 */
export function toJSONPlugin(schema) {
  const existingTransform = schema.get('toJSON')?.transform;

  schema.set('toJSON', {
    virtuals: true,
    transform(doc, ret, options) {
      if (ret._id !== undefined) {
        ret.id = ret._id?.toString ? ret._id.toString() : ret._id;
        delete ret._id;
      }
      delete ret.__v;

      schema.eachPath((pathname, schemaType) => {
        if (schemaType.options?.private) {
          delete ret[pathname];
        }
      });

      if (typeof existingTransform === 'function') {
        return existingTransform(doc, ret, options);
      }
      return ret;
    },
  });
}

export default toJSONPlugin;
