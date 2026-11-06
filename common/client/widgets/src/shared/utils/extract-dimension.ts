export function extractDimension<T>(column: T[], optimistic = true): T[] {
  // an index column could have 1 of 2 cases, either it is multiplied by another column or it is used to multiply a column.
  // for instance [a,b]*[1,2] = [[a,a,b,b], [1,2,1,2]] or [1,2]*[a,b] = [[1,1,2,2], [a,b,a,b]] and if we look at the column with a,b in it,
  // it is either repeating individual elements OR it is repeating the whole array.

  if (column.length <= 1) {
    return column;
  }

  const dimensions: T[] = [column[0]!];
  // check the 1st case (repeating individual elements)
  let numOfRepeatingValues = 1;
  for (let i = 0; i < column.length; i++) {
    // find until next element is different
    if (i === column.values.length - 1 || column[i] !== column[i + 1]) {
      // we found that the next element is different (or we are at the end of the array)
      numOfRepeatingValues = i + 1;
      break;
    }
  }

  for (
    let i = numOfRepeatingValues;
    i < column.length;
    i += numOfRepeatingValues
  ) {
    if (column[i] === dimensions[0]) {
      // this means that the column is repeating the whole array
      break;
    }
    dimensions.push(column[i]!);
  }

  if (!optimistic) {
    const dimensionSize = dimensions.length;
    if (column.length % dimensionSize !== 0) {
      console.error('The column is not a valid dimension', {
        column,
        colSize: column.length,
        arraySize: dimensionSize,
      });
      throw new Error('The column is not a valid dimension');
    }

    const numArrays = column.length / dimensionSize / numOfRepeatingValues;
    for (let a = 0; a < numArrays; a++) {
      for (let j = 0; j < dimensionSize; j++) {
        const firstOfRepeatingValues =
          column[numOfRepeatingValues * j * (a + 1)]!;
        // check it repeats the 'numOfRepeatingValues' times
        for (let i = 1; i < numOfRepeatingValues; i++) {
          const idx = numOfRepeatingValues * j * (a + 1) + i;
          if (column[idx] !== firstOfRepeatingValues) {
            console.error('The column is not a valid dimension', {
              idx,
              column,
            });
            throw new Error('The column is not a valid dimension');
          }
        }
        // ensure each cell in the sub-array is unique
        for (let i = a; i < j; i++) {
          const previousValue = column[numOfRepeatingValues * i * (a + 1)]!;
          if (previousValue === firstOfRepeatingValues) {
            console.error('The column is not a valid dimension', {
              idx: j,
              idx2: i,
              column,
            });
            throw new Error('The column is not a valid dimension');
          }
        }
      }
    }
  }

  return dimensions;
}
