/**
 * Shared Mongoose soft-delete plugin (Model.md §1).
 * Adds `isDeleted` and `deletedAt` fields and filters out soft-deleted
 * documents by default on queries and aggregations unless `{ includeDeleted: true }`
 * is passed in query options or `isDeleted` is explicitly queried.
 */
export function softDeletePlugin(schema) {
  schema.add({
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  });

  const applyNotDeletedFilter = function (next) {
    const options = typeof this.getOptions === 'function' ? this.getOptions() : {};
    const filter = typeof this.getFilter === 'function' ? this.getFilter() : {};

    if (!options.includeDeleted && filter.isDeleted === undefined) {
      this.where({ isDeleted: { $ne: true } });
    }
    next();
  };

  schema.pre('find', applyNotDeletedFilter);
  schema.pre('findOne', applyNotDeletedFilter);
  schema.pre('findOneAndUpdate', applyNotDeletedFilter);
  schema.pre('countDocuments', applyNotDeletedFilter);

  schema.pre('aggregate', function (next) {
    if (this.options?.includeDeleted) {
      return next();
    }
    const pipeline = this.pipeline();
    const firstStage = pipeline[0];
    const hasExplicitIsDeleted =
      firstStage?.$match && Object.prototype.hasOwnProperty.call(firstStage.$match, 'isDeleted');

    if (!hasExplicitIsDeleted) {
      pipeline.unshift({ $match: { isDeleted: { $ne: true } } });
    }
    return next();
  });

  schema.methods.softDelete = function (session = null) {
    this.isDeleted = true;
    this.deletedAt = new Date();
    return this.save({ session });
  };

  schema.methods.restore = function (session = null) {
    this.isDeleted = false;
    this.deletedAt = null;
    return this.save({ session });
  };

  schema.statics.softDeleteById = function (id, session = null) {
    return this.findByIdAndUpdate(
      id,
      { $set: { isDeleted: true, deletedAt: new Date() } },
      { new: true, session }
    );
  };

  schema.statics.restoreById = function (id, session = null) {
    return this.findOneAndUpdate(
      { _id: id, isDeleted: true },
      { $set: { isDeleted: false, deletedAt: null } },
      { new: true, includeDeleted: true, session }
    );
  };
}

export default softDeletePlugin;
